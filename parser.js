/**
 * parser.js — File parsing & question extraction
 * Handles .docx (via mammoth.js) and .pdf (via pdf.js)
 */

// Configure pdf.js worker
if (typeof pdfjsLib !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// ─────────────────────────────────────────────
// File-level text extractors
// ─────────────────────────────────────────────

async function extractDocx(file) {
  const buf = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buf });
  return result.value;
}

async function extractPdf(file) {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let output = '';

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Group text items by rounded Y coordinate (bottom-up → reverse for top-down)
    const lineMap = new Map();
    for (const item of content.items) {
      if (!item.str) continue;
      const y = Math.round(item.transform[5]);
      if (!lineMap.has(y)) lineMap.set(y, []);
      lineMap.get(y).push(item);
    }

    const sortedYs = [...lineMap.keys()].sort((a, b) => b - a); // top-to-bottom
    for (const y of sortedYs) {
      const items = lineMap.get(y).sort((a, b) => a.transform[4] - b.transform[4]);
      const lineText = items.map(i => i.str).join('').trim();
      if (lineText) output += lineText + '\n';
    }
    output += '\n';
  }
  return output;
}

// ─────────────────────────────────────────────
// Section-marker regex (for answer-D contamination fix)
// ─────────────────────────────────────────────
const SECTION_RE = new RegExp(
  '(?:' + [
    'Read the (?:following )?(?:passage|text|dialogue|story)',
    'Passage(?:\\s*\\d+)?\\s*[:\\-]',
    'Cloze text\\s*[:\\-]',
    'Dialogue completion',
    'Antonyms?\\s*[:\\-]',
    'Synonyms?\\s*[:\\-]',
    'Mark the letter',
    'Choose the (?:word|correct|best|one)',
    'Sentence rewriting\\s*[:\\-]',
    'Pronunciation\\s*[:\\-]',
    'Error identification',
    'Identify the (?:word|error)',
    'Fill in(?:\\s+the)?(?:\\s+blank)?s?\\s*[:\\-]',
    'Questions?\\s*\\d+\\s*[-–to]+\\s*\\d+',
    'PART\\s+[IVX\\d]+\\s*[:\\-]',
    'Section\\s+[A-Z\\d]+\\s*[:\\-]',
    'Based on the (?:passage|text|reading|dialogue)',
    'The following (?:passage|text|dialogue)',
    'Listen and (?:choose|circle|mark)',
    'Stress\\s*[:\\-]',
    'Intonation\\s*[:\\-]',
  ].join('|') + ')',
  'i'
);

// ─────────────────────────────────────────────
// Smart line joiner — repairs PDF fragmentation
// ─────────────────────────────────────────────
const STRUCTURAL_START = /^(?:(?:Câu|Question)\s*\d+\s*[:.)]|[A-D]\s*[.)]\s|[a-d]\s*[.)]\s)/i;

function smartJoin(lines) {
  const out = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { out.push(''); continue; }

    // Never merge structural lines into the previous line
    if (STRUCTURAL_START.test(line)) {
      out.push(line);
      continue;
    }

    // Try to continue the previous line if it looks incomplete
    const prev = out[out.length - 1];
    if (prev && prev.trim() && !STRUCTURAL_START.test(prev) && !/[.?!:;]$/.test(prev.trim())) {
      out[out.length - 1] = prev + ' ' + line;
    } else {
      out.push(line);
    }
  }
  return out;
}

// ─────────────────────────────────────────────
// Escape HTML (safety for display)
// ─────────────────────────────────────────────
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─────────────────────────────────────────────
// Format dialogue answers: inject <br> before b. c. d.
// ─────────────────────────────────────────────
export function formatDialogue(text) {
  const safe = escapeHtml(text);
  // Insert <br> before b. c. d. when preceded by whitespace
  return safe.replace(/\s+([b-d])\.\s+/g, '<br>$1.&nbsp;');
}

// ─────────────────────────────────────────────
// Parse answer key  "1A 2B 3C …"  →  {1:'A', 2:'B', …}
// ─────────────────────────────────────────────
export function parseAnswerKey(raw) {
  const key = {};
  if (!raw || !raw.trim()) return key;
  for (const m of raw.matchAll(/(\d+)\s*[.):\s]?\s*([A-Da-d])/g)) {
    key[parseInt(m[1])] = m[2].toUpperCase();
  }
  return key;
}

// ─────────────────────────────────────────────
// Core question parser
// Returns { questions: [...], passages: { id: text } }
// ─────────────────────────────────────────────
export function parseQuestions(rawText) {
  const lines = smartJoin(rawText.split('\n'));

  const questions = [];
  const passages  = {};       // passageId → text

  let currentQ       = null;
  let currentAnsKey  = null;  // 'A'|'B'|'C'|'D'
  let passageBuffer  = [];    // text lines accumulating outside questions
  let currentPassId  = null;  // active passage group ID
  let passIdCounter  = 0;

  const Q_RE = /^(?:Câu|Question)\s*(\d+)\s*[:.)\s]\s*(.*)/i;
  const A_RE = /^([A-D])\s*[.)]\s*(.*)/i;

  function saveQuestion() {
    if (!currentQ) return;

    // Fix answer D contamination
    if (currentQ.answers.D !== null) {
      const d = currentQ.answers.D;
      const mi = d.search(SECTION_RE);
      if (mi > 1) {
        const trailing = d.slice(mi).trim();
        currentQ.answers.D = d.slice(0, mi).trim();
        if (trailing.length > 40) passageBuffer.push(trailing);
      }
    }

    questions.push(currentQ);
    currentQ = null;
    currentAnsKey = null;
  }

  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;

    const qM = t.match(Q_RE);
    const aM = t.match(A_RE);

    if (qM) {
      saveQuestion();

      // Resolve passage assignment from accumulated buffer
      let thisPassId = currentPassId; // inherit current group by default

      if (passageBuffer.length > 0) {
        const pText = passageBuffer.join('\n').trim();
        passageBuffer = [];

        if (pText.length > 80) {
          // Substantial text → new passage group
          passIdCounter++;
          thisPassId = passIdCounter;
          passages[thisPassId] = pText;
          currentPassId = thisPassId;
        } else {
          // Short header → end current group, no new passage
          currentPassId = null;
          thisPassId = null;
        }
      }

      currentQ = {
        number: parseInt(qM[1]),
        text:   qM[2].trim(),
        answers:{ A:null, B:null, C:null, D:null },
        passageId: thisPassId,
      };
      currentAnsKey = null;

    } else if (aM && currentQ) {
      currentAnsKey = aM[1].toUpperCase();
      currentQ.answers[currentAnsKey] = aM[2].trim();

    } else if (currentQ && currentAnsKey) {
      // Continuation of current answer line
      currentQ.answers[currentAnsKey] += ' ' + t;

    } else if (currentQ) {
      // Continuation of question text (before first answer)
      currentQ.text += ' ' + t;

    } else {
      // Outside any question — potential passage/instruction text
      if (t.length > 2) passageBuffer.push(t);
    }
  }

  saveQuestion();
  return { questions, passages };
}

// ─────────────────────────────────────────────
// Group questions for rendering
// ─────────────────────────────────────────────
export function groupQuestions(questions) {
  const groups = [];
  let cur = null;

  for (const q of questions) {
    if (q.passageId !== null) {
      if (cur && cur.passageId === q.passageId) {
        cur.questions.push(q);
      } else {
        cur = { passageId: q.passageId, questions: [q] };
        groups.push(cur);
      }
    } else {
      cur = null;
      groups.push({ passageId: null, questions: [q] });
    }
  }

  return groups;
}

// ─────────────────────────────────────────────
// Public entry point
// ─────────────────────────────────────────────
export async function parseFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  let raw = '';

  if (ext === 'docx') {
    raw = await extractDocx(file);
  } else if (ext === 'pdf') {
    raw = await extractPdf(file);
  } else {
    throw new Error('Định dạng không hỗ trợ. Vui lòng dùng file .docx hoặc .pdf');
  }

  return parseQuestions(raw);
}

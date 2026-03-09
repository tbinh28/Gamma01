/**
 * ui.js — DOM rendering & display logic
 */
import { groupQuestions, formatDialogue, escapeHtml } from './parser.js';

// ─────────────────────────────────────────────
// Screen switcher
// ─────────────────────────────────────────────
export function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ─────────────────────────────────────────────
// Timer display
// ─────────────────────────────────────────────
export function updateTimer(secondsLeft, totalSeconds) {
  const el = document.getElementById('timer-display');
  const m  = Math.floor(secondsLeft / 60);
  const s  = secondsLeft % 60;
  el.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

  const pct = secondsLeft / totalSeconds;
  el.className = 'text-[2rem] font-black tabular-nums leading-none ';
  el.className += pct > 0.25 ? 'timer-ok' : pct > 0.1 ? 'timer-warn' : 'timer-critical';
}

// ─────────────────────────────────────────────
// Progress bar
// ─────────────────────────────────────────────
export function updateProgress(answered, total) {
  document.getElementById('answered-count').textContent = answered;
  document.getElementById('total-count').textContent    = total;
  const pct = total ? (answered / total * 100) : 0;
  document.getElementById('progress-bar').style.width  = pct + '%';
}

// ─────────────────────────────────────────────
// Single answer option HTML (quiz mode)
// ─────────────────────────────────────────────
function answerOptionHtml(qNum, letter, text) {
  const html = formatDialogue(text || '');
  return `
  <label class="answer-opt flex items-start gap-3 p-4 border-2 border-slate-200 rounded-2xl cursor-pointer hover:border-brand-300 hover:bg-brand-50 select-none"
         data-q="${qNum}" data-ans="${letter}">
    <input type="radio" name="q${qNum}" value="${letter}" class="hidden" />
    <span class="ans-badge shrink-0 w-9 h-9 flex items-center justify-center border-2 border-slate-300 rounded-xl font-black text-sm text-slate-600 transition-all">${letter}</span>
    <span class="flex-1 text-base font-medium text-slate-700 leading-relaxed pt-1">${html}</span>
  </label>`;
}

// ─────────────────────────────────────────────
// Single question card HTML (quiz mode)
// ─────────────────────────────────────────────
function questionCardHtml(q) {
  const opts = ['A','B','C','D']
    .filter(l => q.answers[l] !== null)
    .map(l => answerOptionHtml(q.number, l, q.answers[l]))
    .join('');

  return `
  <div class="question-card bg-white rounded-3xl border border-slate-100 overflow-hidden q-enter"
       id="qcard-${q.number}" data-q-num="${q.number}"
       style="box-shadow:0 2px 12px rgba(0,0,0,.05)">
    <div class="p-5 pb-4">
      <div class="flex items-start gap-3 mb-4">
        <span class="shrink-0 w-9 h-9 text-white text-sm font-black rounded-xl flex items-center justify-center"
              style="background:linear-gradient(135deg,#5B4FFF,#8B5CF6)">${q.number}</span>
        <p class="flex-1 text-base font-semibold text-slate-800 leading-relaxed pt-0.5">${escapeHtml(q.text)}</p>
      </div>
      <div class="space-y-2.5">${opts}</div>
    </div>
  </div>`;
}

// ─────────────────────────────────────────────
// Render quiz content (questions + passage groups)
// ─────────────────────────────────────────────
export function renderQuizContent(questions, passages) {
  const groups    = groupQuestions(questions);
  const container = document.getElementById('questions-container');

  // Measure header height to set correct sticky offset for passages
  const headerH = document.getElementById('quiz-header').offsetHeight || 72;

  container.innerHTML = groups.map(group => {
    const qHtml = group.questions.map(q => questionCardHtml(q)).join('');

    if (group.passageId && passages[group.passageId]) {
      const pText = passages[group.passageId];
      const pHtml = pText.split('\n')
        .filter(l => l.trim())
        .map(l => `<p class="mb-2 text-sm leading-relaxed text-slate-600">${escapeHtml(l)}</p>`)
        .join('');

      return `
        <div class="passage-group">
          <div class="passage-sticky bg-white rounded-3xl border border-slate-200 overflow-y-auto"
               style="position:sticky;top:${headerH + 8}px;z-index:40;max-height:38vh;box-shadow:0 4px 24px rgba(91,79,255,.12)">
            <div class="flex items-center gap-2 px-4 py-3 border-b border-slate-100 bg-brand-50/50">
              <span class="text-base">📖</span>
              <h3 class="text-xs font-black text-brand-700 uppercase tracking-widest">Đoạn Văn</h3>
            </div>
            <div class="px-4 py-3">${pHtml}</div>
          </div>
          <div class="questions-in-group space-y-4 mt-4">${qHtml}</div>
        </div>`;
    }

    return qHtml;
  }).join('');
}

// ─────────────────────────────────────────────
// Handle answer click — update UI selection
// ─────────────────────────────────────────────
export function selectAnswerUI(clickedLabel) {
  const qNum = clickedLabel.dataset.q;
  document.querySelectorAll(`.answer-opt[data-q="${qNum}"]`).forEach(l => l.classList.remove('selected'));
  clickedLabel.classList.add('selected');
  const radio = clickedLabel.querySelector('input[type="radio"]');
  if (radio) radio.checked = true;
}

// ─────────────────────────────────────────────
// Result screen: single answer option HTML
// ─────────────────────────────────────────────
function resultOptionHtml(qNum, letter, text, userAns, correctAns) {
  const html = formatDialogue(text || '');
  let cls = '';

  if (correctAns) {
    if (letter === correctAns && letter === userAns)  cls = 'res-correct';
    else if (letter === userAns && letter !== correctAns) cls = 'res-wrong';
    else if (letter === correctAns && userAns && letter !== userAns) cls = 'res-show-correct';
  } else {
    // No answer key — just show what user picked
    if (letter === userAns) cls = 'selected';
  }

  return `
  <div class="answer-opt flex items-start gap-3 p-4 border-2 border-slate-200 rounded-2xl ${cls}">
    <span class="ans-badge shrink-0 w-9 h-9 flex items-center justify-center border-2 border-slate-300 rounded-xl font-black text-sm text-slate-600 transition-all">${letter}</span>
    <span class="flex-1 text-base font-medium text-slate-700 leading-relaxed pt-1">${html}</span>
  </div>`;
}

// ─────────────────────────────────────────────
// Result screen: single question card
// ─────────────────────────────────────────────
function resultCardHtml(q, userAns, correctAns) {
  const opts = ['A','B','C','D']
    .filter(l => q.answers[l] !== null)
    .map(l => resultOptionHtml(q.number, l, q.answers[l], userAns, correctAns))
    .join('');

  // Status badge
  let badge = '';
  if (correctAns) {
    if (!userAns)
      badge = `<span class="text-xs font-bold px-2.5 py-1 bg-slate-100 text-slate-500 rounded-full">Bỏ trống</span>`;
    else if (userAns === correctAns)
      badge = `<span class="text-xs font-bold px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-full">✓ Đúng</span>`;
    else
      badge = `<span class="text-xs font-bold px-2.5 py-1 bg-red-100 text-red-600 rounded-full">✗ Sai (Đáp án: ${correctAns})</span>`;
  } else if (userAns) {
    badge = `<span class="text-xs font-bold px-2.5 py-1 bg-brand-100 text-brand-700 rounded-full">Đã chọn: ${userAns}</span>`;
  } else {
    badge = `<span class="text-xs font-bold px-2.5 py-1 bg-slate-100 text-slate-500 rounded-full">Bỏ trống</span>`;
  }

  const numBg = !correctAns || !userAns ? '#64748B'
    : userAns === correctAns ? '#059669' : '#DC2626';

  return `
  <div class="bg-white rounded-3xl border border-slate-100 overflow-hidden" style="box-shadow:0 2px 12px rgba(0,0,0,.05)">
    <div class="p-5 pb-4">
      <div class="flex items-start gap-3 mb-1">
        <span class="shrink-0 w-9 h-9 text-white text-sm font-black rounded-xl flex items-center justify-center" style="background:${numBg}">${q.number}</span>
        <div class="flex-1 min-w-0">
          <p class="text-base font-semibold text-slate-800 leading-relaxed">${escapeHtml(q.text)}</p>
          <div class="mt-2">${badge}</div>
        </div>
      </div>
      <div class="space-y-2.5 mt-4">${opts}</div>
    </div>
  </div>`;
}

// ─────────────────────────────────────────────
// Render full result screen
// ─────────────────────────────────────────────
export function renderResults(questions, passages, userAnswers, answerKey) {
  const hasKey   = Object.keys(answerKey).length > 0;
  const total    = questions.length;
  let correct = 0, wrong = 0, skipped = 0;

  for (const q of questions) {
    const ua = userAnswers[q.number];
    const ca = answerKey[q.number];
    if (!ua) { skipped++; continue; }
    if (hasKey) {
      if (ca && ua === ca) correct++;
      else wrong++;
    } else {
      correct++; // count "answered" as correct for display
    }
  }

  // Score display
  if (hasKey) {
    document.getElementById('result-score').textContent    = `${correct}/${total}`;
    const pct = Math.round(correct / total * 100);
    document.getElementById('result-subtitle').textContent = `${pct}% chính xác`;

    // Header colour
    const h = document.getElementById('result-header');
    if (pct >= 80)      h.style.background = 'linear-gradient(135deg,#059669,#0f766e)';
    else if (pct >= 50) h.style.background = 'linear-gradient(135deg,#5B4FFF,#8B5CF6)';
    else                h.style.background = 'linear-gradient(135deg,#DC2626,#e11d48)';
  } else {
    const answered = total - skipped;
    document.getElementById('result-score').textContent    = `${answered}/${total}`;
    document.getElementById('result-subtitle').textContent = 'Đáp án đã chọn';
    document.getElementById('result-header').style.background = 'linear-gradient(135deg,#5B4FFF,#8B5CF6)';
    correct = answered; wrong = 0;
  }

  document.getElementById('stat-correct').textContent = correct;
  document.getElementById('stat-wrong').textContent   = hasKey ? wrong : '—';
  document.getElementById('stat-skip').textContent    = skipped;

  // Render question review list
  document.getElementById('result-questions').innerHTML =
    questions.map(q => resultCardHtml(q, userAnswers[q.number], answerKey[q.number])).join('');
}

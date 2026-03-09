/**
 * app.js — Application state, event handling, timer
 */
import { parseFile, parseAnswerKey } from './parser.js';
import {
  showScreen, renderQuizContent, renderResults,
  updateTimer, updateProgress, selectAnswerUI
} from './ui.js';

// ─────────────────────────────────────────────
// App State
// ─────────────────────────────────────────────
const state = {
  questions:    [],
  passages:     {},
  userAnswers:  {},   // { qNum: letter }
  answerKey:    {},   // { qNum: letter }
  totalSecs:    0,
  timeLeft:     0,
  timerHandle:  null,
};

// ─────────────────────────────────────────────
// Utility
// ─────────────────────────────────────────────
function $(id) { return document.getElementById(id); }

function showError(msg) {
  const el = $('setup-error');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function setLoading(on) {
  $('loading-overlay').classList.toggle('hidden', !on);
}

function answeredCount() {
  return Object.keys(state.userAnswers).length;
}

// ─────────────────────────────────────────────
// Setup screen — File Upload
// ─────────────────────────────────────────────
function onFileSelected(file) {
  if (!file) return;
  $('upload-idle').classList.add('hidden');
  $('upload-done').classList.remove('hidden');
  $('file-name-display').textContent = file.name;
  $('setup-error').classList.add('hidden');
}

$('file-input').addEventListener('change', e => onFileSelected(e.target.files[0]));

const uploadZone = $('upload-zone');
uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) {
    // Assign to file input for later retrieval
    const dt = new DataTransfer();
    dt.items.add(file);
    $('file-input').files = dt.files;
    onFileSelected(file);
  }
});

// ─────────────────────────────────────────────
// Setup screen — Timer ± buttons
// ─────────────────────────────────────────────
$('time-minus').addEventListener('click', () => {
  const inp = $('time-input');
  inp.value = Math.max(1, (parseInt(inp.value) || 45) - 5);
});
$('time-plus').addEventListener('click', () => {
  const inp = $('time-input');
  inp.value = Math.min(180, (parseInt(inp.value) || 45) + 5);
});

// ─────────────────────────────────────────────
// Setup screen — Toggle answer key panel
// ─────────────────────────────────────────────
$('toggle-key-btn').addEventListener('click', () => {
  const panel   = $('key-panel');
  const chevron = $('key-chevron');
  const hidden  = panel.classList.toggle('hidden');
  chevron.style.transform = hidden ? '' : 'rotate(180deg)';
});

// ─────────────────────────────────────────────
// Setup screen — Start button
// ─────────────────────────────────────────────
$('start-btn').addEventListener('click', async () => {
  const file    = $('file-input').files[0];
  const minutes = parseInt($('time-input').value) || 45;
  const keyRaw  = $('answer-key-input').value;

  // Validation
  if (!file) { showError('⚠️ Vui lòng chọn file đề thi!'); return; }
  if (minutes < 1 || minutes > 180) { showError('⚠️ Thời gian phải từ 1–180 phút!'); return; }

  $('setup-error').classList.add('hidden');
  setLoading(true);

  try {
    const { questions, passages } = await parseFile(file);

    if (questions.length === 0) {
      throw new Error('Không tìm thấy câu hỏi trong file.\nKiểm tra format: câu hỏi bắt đầu bằng "Câu N:" hoặc "Question N:"');
    }

    state.questions   = questions;
    state.passages    = passages;
    state.userAnswers = {};
    state.answerKey   = parseAnswerKey(keyRaw);
    state.totalSecs   = minutes * 60;
    state.timeLeft    = state.totalSecs;

    beginQuiz();
  } catch (err) {
    showError('❌ ' + (err.message || 'Lỗi đọc file. Vui lòng thử lại.'));
    console.error('[parseFile]', err);
  } finally {
    setLoading(false);
  }
});

// ─────────────────────────────────────────────
// Quiz — start / restart
// ─────────────────────────────────────────────
function beginQuiz() {
  renderQuizContent(state.questions, state.passages);
  updateProgress(0, state.questions.length);
  updateTimer(state.timeLeft, state.totalSecs);
  showScreen('screen-quiz');
  startTimer();
}

function startTimer() {
  clearInterval(state.timerHandle);
  state.timerHandle = setInterval(() => {
    state.timeLeft = Math.max(0, state.timeLeft - 1);
    updateTimer(state.timeLeft, state.totalSecs);
    if (state.timeLeft === 0) {
      clearInterval(state.timerHandle);
      doSubmit(true);
    }
  }, 1000);
}

// ─────────────────────────────────────────────
// Quiz — answer clicks (event delegation)
// ─────────────────────────────────────────────
$('questions-container').addEventListener('click', e => {
  const label = e.target.closest('.answer-opt');
  if (!label) return;

  const qNum = parseInt(label.dataset.q);
  const ans  = label.dataset.ans;
  if (!qNum || !ans) return;

  const wasNew = !state.userAnswers[qNum];
  state.userAnswers[qNum] = ans;
  selectAnswerUI(label);

  if (wasNew) {
    updateProgress(answeredCount(), state.questions.length);
  }
});

// ─────────────────────────────────────────────
// Quiz — submit flow
// ─────────────────────────────────────────────
$('submit-btn').addEventListener('click', () => {
  const skipped = state.questions.length - answeredCount();
  $('modal-msg').textContent = skipped > 0
    ? `Còn ${skipped} câu chưa làm. Bạn vẫn muốn nộp?`
    : `Bạn đã hoàn thành tất cả ${state.questions.length} câu.`;
  $('submit-modal').classList.remove('hidden');
});

$('modal-cancel').addEventListener('click', () => $('submit-modal').classList.add('hidden'));

$('modal-confirm').addEventListener('click', () => {
  $('submit-modal').classList.add('hidden');
  doSubmit();
});

function doSubmit(autoSubmit = false) {
  clearInterval(state.timerHandle);
  renderResults(state.questions, state.passages, state.userAnswers, state.answerKey);
  showScreen('screen-result');
}

// ─────────────────────────────────────────────
// Result screen — Retry
// ─────────────────────────────────────────────
$('retry-btn').addEventListener('click', () => {
  state.userAnswers = {};
  state.timeLeft    = state.totalSecs;
  beginQuiz();
});

// ─────────────────────────────────────────────
// Result screen — Home
// ─────────────────────────────────────────────
$('home-btn').addEventListener('click', () => {
  clearInterval(state.timerHandle);

  // Reset upload zone
  $('file-input').value = '';
  $('upload-idle').classList.remove('hidden');
  $('upload-done').classList.add('hidden');
  $('setup-error').classList.add('hidden');
  $('time-input').value = 45;

  showScreen('screen-setup');
});

// ─────────────────────────────────────────────
// Close modal on backdrop tap
// ─────────────────────────────────────────────
$('submit-modal').addEventListener('click', e => {
  if (e.target === $('submit-modal')) $('submit-modal').classList.add('hidden');
});

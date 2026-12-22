/**
 * math-duel.js — Game 2: Si Jago Berhitung ("Sirkuit Grand Prix Siang Cerah")
 * Duel multi-touch simultan untuk IFP 72" dengan tema Stadion Grand Prix Siang Cerah,
 * Fase A/B/C Kurikulum Merdeka 2025, 9 mode numerasi (termasuk Pecahan, Waktu & Satuan,
 * Uang Rupiah, dan Soal Cerita Kilat + Web Speech), Nitro Combo, Mode Bahas Guru, & Podium Juara.
 */

import { sfx, launchConfetti } from './audio.js';
import {
  escapeArcadeHtml,
  renderMascot,
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  renderTeacherDiscussModal,
  cleanupArcadeFx,
} from './arcade-fx.js';

const FASE_CONFIG = {
  'fase-a': { name: 'Fase A (Kls 1–2)', short: 'Fase A' },
  'fase-b': { name: 'Fase B (Kls 3–4)', short: 'Fase B' },
  'fase-c': { name: 'Fase C (Kls 5–6)', short: 'Fase C' },
};

const OP_CONFIG = {
  add: { name: 'Penjumlahan', symbol: '+', icon: '➕' },
  sub: { name: 'Pengurangan', symbol: '−', icon: '➖' },
  mul: { name: 'Perkalian', symbol: '×', icon: '✖️' },
  div: { name: 'Pembagian', symbol: '÷', icon: '➗' },
  mix: { name: 'Campuran', symbol: '🔀', icon: '🔀' },
  frac: { name: 'Pecahan Dasar & Senilai', symbol: '🍰', icon: '🍰' },
  time: { name: 'Waktu & Satuan', symbol: '⏰', icon: '⏰' },
  money: { name: 'Uang Rupiah & Kembalian', symbol: '💵', icon: '💵' },
  story: { name: 'Soal Cerita Kilat', symbol: '📖', icon: '📖' },
};

const DIFF_CONFIG = {
  mudah: { name: 'Mudah' },
  sedang: { name: 'Sedang' },
  hebat: { name: 'Hebat' },
};

function createTeamState() {
  return {
    score: 0,
    streak: 0,
    bestStreak: 0,
    answered: 0,
    correctCount: 0,
    wrongCount: 0,
    wrongLog: [],
    currentQuestion: null,
    options: [],
    lastTapTime: 0,
    mood: 'idle',
  };
}

const questionLocked = { red: false, blue: false };
const pendingNextQuestion = { red: false, blue: false };

const gameState = {
  active: false,
  isPaused: false,
  fase: 'fase-b', // 'fase-a' | 'fase-b' | 'fase-c'
  operation: 'mul', // 'add' | 'sub' | 'mul' | 'div' | 'mix' | 'frac' | 'time' | 'money' | 'story'
  difficulty: 'sedang', // 'mudah' | 'sedang' | 'hebat'
  targetScore: 10,
  questionLocked,
  red: createTeamState(),
  blue: createTeamState(),
};

let mathAbortController = null;
const _pendingMathTimeouts = new Set();

function scheduleMathTimeout(fn, delayMs) {
  const id = setTimeout(() => {
    _pendingMathTimeouts.delete(id);
    fn();
  }, delayMs);
  _pendingMathTimeouts.add(id);
  return id;
}

function clearPendingMathTimeouts() {
  for (const id of _pendingMathTimeouts) {
    clearTimeout(id);
  }
  _pendingMathTimeouts.clear();
}

export function cleanupMathDuel() {
  clearPendingMathTimeouts();
  sfx.stopSpeech();
  cleanupArcadeFx();
  if (mathAbortController) {
    mathAbortController.abort();
    mathAbortController = null;
  }
  questionLocked.red = false;
  questionLocked.blue = false;
  pendingNextQuestion.red = false;
  pendingNextQuestion.blue = false;
  gameState.active = false;
  gameState.isPaused = false;
}

export const cleanup = cleanupMathDuel;

// ════════════════════════════════════════════════════════════════════════════
// Pure Helpers: Fisher-Yates Shuffle, Formatting & Smart Distractors
// ════════════════════════════════════════════════════════════════════════════

function fisherYatesShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function randInt(min, max) {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function formatRupiah(amount) {
  const num = Math.max(0, Math.round(Number(amount) || 0));
  const formatted = String(num).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp${formatted}`;
}

function generateNumericDistractors(correct, activeOp, a, b) {
  const options = new Set([correct]);
  const candidates = [];
  const maxReasonable = Math.max(correct * 2 + 12, correct + 25);

  if (activeOp === 'composite') {
    candidates.push(correct + 1, correct - 1, correct + 2, correct - 2, correct + 5, correct - 5, correct + 10, correct - 10);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      candidates.push(a * b);
    }
  } else if (activeOp === 'add') {
    candidates.push(correct + 1, correct - 1, correct + 2, correct - 2, correct + 10, correct - 10, correct + 5, correct - 5);
    const s = String(correct);
    if (s.length === 2 && s[0] !== s[1]) {
      const swapped = parseInt(s[1] + s[0], 10);
      if (Math.abs(swapped - correct) <= Math.max(18, correct)) {
        candidates.push(swapped);
      }
    }
  } else if (activeOp === 'sub') {
    candidates.push(correct + 1, correct - 1, correct + 2, correct - 2, correct + 10, correct - 10, correct + 5, correct - 5);
    if (Number.isFinite(b) && Math.abs(b - correct) <= 12) {
      candidates.push(b);
    }
  } else if (activeOp === 'mul') {
    if (Number.isFinite(a) && Number.isFinite(b)) {
      candidates.push((a - 1) * b, (a + 1) * b, a * (b - 1), a * (b + 1));
      if (correct <= 45) candidates.push(a + b);
    }
    candidates.push(correct + 2, correct - 2, correct + 5, correct - 5, correct + 10, correct - 10);
  } else if (activeOp === 'div') {
    // Plausible close quotients — never a * b!
    candidates.push(correct + 1, correct - 1, correct + 2, correct - 2, correct + 3, correct - 3, correct + 5, correct - 5);
    if (Number.isFinite(b) && b > 0 && b !== correct && b <= maxReasonable) {
      candidates.push(b);
    }
  } else {
    candidates.push(correct + 1, correct - 1, correct + 2, correct - 2, correct + 5, correct - 5, correct + 10, correct - 10);
  }

  for (const raw of fisherYatesShuffle(candidates)) {
    if (options.size >= 4) break;
    const val = Math.round(raw);
    if (val > 0 && val !== correct && val <= maxReasonable && !options.has(val)) {
      options.add(val);
    }
  }

  const fallbackDeltas = [-1, 1, -2, 2, -3, 3, -5, 5, -10, 10, -4, 4, 6, 7, 8, 9, 12];
  for (const d of fallbackDeltas) {
    if (options.size >= 4) break;
    const val = correct + d;
    if (val > 0 && !options.has(val)) {
      options.add(val);
    }
  }

  return fisherYatesShuffle(Array.from(options));
}

function buildQuickTip(activeOp, a, b, correct, expr) {
  if (activeOp === 'add') {
    if (a < 10 && b < 10) {
      return `Mulai dari angka lebih besar (${Math.max(a, b)}), lalu hitung maju ${Math.min(a, b)} langkah → ${correct}.`;
    }
    const tens = Math.floor(a / 10) * 10 + Math.floor(b / 10) * 10;
    const ones = (a % 10) + (b % 10);
    return `Pisah puluhan & satuan: ${tens} + ${ones} = ${correct}.`;
  }
  if (activeOp === 'sub') {
    return `Cek cepat dengan membalik jadi penjumlahan: ${b} + ${correct} = ${a}.`;
  }
  if (activeOp === 'mul') {
    if (a === 5 || b === 5) {
      const other = a === 5 ? b : a;
      return `Trik × 5: kalikan ${other} dengan 10 (${other * 10}), lalu bagi 2 → ${correct}.`;
    }
    if (a === 9 || b === 9) {
      const other = a === 9 ? b : a;
      return `Trik × 9: ${other} × 10 = ${other * 10}, lalu kurangi ${other} → ${correct}.`;
    }
    return `${a} × ${b} berarti menjumlahkan ${b} sebanyak ${a} kali = ${correct}.`;
  }
  if (activeOp === 'div') {
    return `Balik menjadi perkalian: ${b} × berapa supaya hasilnya ${a}? Jawabannya ${correct}!`;
  }
  if (activeOp === 'composite') {
    return `Kerjakan yang di dalam kurung dulu: ${a} × ${b} = ${a * b}, lalu selesaikan ${expr} = ${correct}.`;
  }
  return `Hasil akhir dari ${expr || `${a} dan ${b}`} adalah ${correct}.`;
}

// ════════════════════════════════════════════════════════════════════════════
// Kurikulum Merdeka SD 2025 Generators (9 Modes × 3 Fases × 3 Difficulties)
// ════════════════════════════════════════════════════════════════════════════

function generateArithmeticQuestion(op, fase, diff) {
  let activeOp = op;
  if (op === 'mix') {
    if (fase === 'fase-a') {
      // Fase A (Kls 1-2) tidak pernah mendapat pembagian pada mode Campuran
      const opsA = diff === 'mudah' ? ['add', 'sub'] : ['add', 'sub', 'mul'];
      activeOp = pickOne(opsA);
    } else if (fase === 'fase-c' && diff === 'hebat' && Math.random() < 0.45) {
      activeOp = 'composite';
    } else if (fase === 'fase-b' && diff === 'hebat' && Math.random() < 0.3) {
      activeOp = 'composite';
    } else {
      activeOp = pickOne(['add', 'sub', 'mul', 'div']);
    }
  }

  let a = 1;
  let b = 1;
  let symbol = '+';
  let correct = 2;
  let expr = null;

  if (activeOp === 'composite') {
    const isAdd = Math.random() < 0.6;
    const maxFactor = fase === 'fase-c' ? 11 : 8;
    a = randInt(2, maxFactor);
    b = randInt(2, maxFactor);
    const c = randInt(2, fase === 'fase-c' ? 24 : 14);
    const product = a * b;
    if (isAdd) {
      correct = product + c;
      expr = `(${a} × ${b}) + ${c}`;
    } else {
      const safeC = Math.min(product - 1, c);
      correct = product - safeC;
      expr = `(${a} × ${b}) − ${safeC}`;
    }
  } else if (activeOp === 'add') {
    symbol = '+';
    if (fase === 'fase-a') {
      if (diff === 'mudah') { a = randInt(1, 9); b = randInt(1, 9); }
      else if (diff === 'sedang') { a = randInt(8, 22); b = randInt(4, 15); }
      else { a = randInt(15, 45); b = randInt(12, 35); }
    } else if (fase === 'fase-b') {
      if (diff === 'mudah') { a = randInt(10, 34); b = randInt(8, 24); }
      else if (diff === 'sedang') { a = randInt(24, 75); b = randInt(15, 58); }
      else { a = randInt(48, 165); b = randInt(32, 135); }
    } else {
      if (diff === 'mudah') { a = randInt(35, 115); b = randInt(25, 95); }
      else if (diff === 'sedang') { a = randInt(85, 240); b = randInt(65, 210); }
      else { a = randInt(145, 480); b = randInt(125, 420); }
    }
    correct = a + b;
  } else if (activeOp === 'sub') {
    symbol = '−';
    let minDiff = 1, maxDiff = 9, minB = 1, maxB = 9;
    if (fase === 'fase-a') {
      if (diff === 'mudah') { minDiff = 1; maxDiff = 8; minB = 1; maxB = 7; }
      else if (diff === 'sedang') { minDiff = 4; maxDiff = 16; minB = 4; maxB = 14; }
      else { minDiff = 10; maxDiff = 30; minB = 8; maxB = 25; }
    } else if (fase === 'fase-b') {
      if (diff === 'mudah') { minDiff = 5; maxDiff = 24; minB = 6; maxB = 22; }
      else if (diff === 'sedang') { minDiff = 14; maxDiff = 55; minB = 14; maxB = 45; }
      else { minDiff = 28; maxDiff = 125; minB = 22; maxB = 95; }
    } else {
      if (diff === 'mudah') { minDiff = 20; maxDiff = 75; minB = 18; maxB = 65; }
      else if (diff === 'sedang') { minDiff = 45; maxDiff = 165; minB = 35; maxB = 140; }
      else { minDiff = 85; maxDiff = 340; minB = 65; maxB = 260; }
    }
    const diffVal = randInt(minDiff, maxDiff);
    b = randInt(minB, maxB);
    a = b + diffVal;
    correct = diffVal;
  } else if (activeOp === 'mul') {
    symbol = '×';
    if (fase === 'fase-a') {
      if (diff === 'mudah') { a = randInt(1, 3); b = randInt(1, 5); }
      else if (diff === 'sedang') { a = randInt(2, 5); b = randInt(2, 5); }
      else { a = randInt(2, 6); b = randInt(2, 7); }
    } else if (fase === 'fase-b') {
      if (diff === 'mudah') { a = randInt(2, 6); b = randInt(2, 6); }
      else if (diff === 'sedang') { a = randInt(2, 10); b = randInt(2, 10); }
      else { a = randInt(4, 12); b = randInt(4, 12); }
    } else {
      if (diff === 'mudah') { a = randInt(4, 10); b = randInt(3, 9); }
      else if (diff === 'sedang') { a = randInt(6, 14); b = randInt(4, 12); }
      else { a = randInt(8, 18); b = randInt(6, 14); }
    }
    correct = a * b;
  } else {
    // div
    symbol = '÷';
    let minDiv = 2, maxDiv = 5, minQ = 2, maxQ = 5;
    if (fase === 'fase-a') {
      if (diff === 'mudah') { minDiv = 2; maxDiv = 3; minQ = 2; maxQ = 5; }
      else if (diff === 'sedang') { minDiv = 2; maxDiv = 5; minQ = 2; maxQ = 6; }
      else { minDiv = 2; maxDiv = 6; minQ = 2; maxQ = 8; }
    } else if (fase === 'fase-b') {
      if (diff === 'mudah') { minDiv = 2; maxDiv = 6; minQ = 2; maxQ = 6; }
      else if (diff === 'sedang') { minDiv = 2; maxDiv = 9; minQ = 2; maxQ = 9; }
      else { minDiv = 3; maxDiv = 12; minQ = 3; maxQ = 12; }
    } else {
      if (diff === 'mudah') { minDiv = 3; maxDiv = 9; minQ = 4; maxQ = 12; }
      else if (diff === 'sedang') { minDiv = 4; maxDiv = 12; minQ = 6; maxQ = 16; }
      else { minDiv = 5; maxDiv = 15; minQ = 8; maxQ = 22; }
    }
    b = randInt(minDiv, maxDiv);
    correct = randInt(minQ, maxQ);
    a = b * correct;
  }

  const display = expr || `${a} ${symbol} ${b}`;
  const options = generateNumericDistractors(correct, activeOp, a, b).map(String);
  const tip = buildQuickTip(activeOp, a, b, correct, expr);

  return {
    display,
    correct: String(correct),
    options,
    tip,
    speakText: `Berapakah hasil dari ${display}?`,
    badge: OP_CONFIG[activeOp]?.name || 'Berhitung',
    isCompactText: false,
    isStory: false,
  };
}

function gcdInt(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function fractionCanonicalKey(opt) {
  const s = String(opt || '').trim();
  const fracMatch = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const n = parseInt(fracMatch[1], 10);
    const d = parseInt(fracMatch[2], 10);
    if (d > 0) {
      const g = gcdInt(n, d);
      return `${n / g}/${d / g}`;
    }
  }
  const pctMatch = s.match(/^(\d+(?:[.,]\d+)?)%$/);
  if (pctMatch) {
    const p = parseFloat(pctMatch[1].replace(',', '.'));
    if (Number.isFinite(p)) return `pct:${p}`;
  }
  const intMatch = s.match(/^(\d+)$/);
  if (intMatch) {
    return `${parseInt(intMatch[1], 10)}/1`;
  }
  return s;
}

function buildDistinctFractionOptions(ansStr, rawCands, den) {
  const opts = [ansStr];
  const seenKeys = new Set([fractionCanonicalKey(ansStr)]);
  const tryAdd = (cand) => {
    if (opts.length >= 4) return;
    if (!cand || cand === `${den}/${den}`) return;
    const key = fractionCanonicalKey(cand);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    opts.push(cand);
  };

  for (const c of fisherYatesShuffle(rawCands)) {
    tryAdd(c);
  }

  for (let d = den; d <= den + 3 && opts.length < 4; d++) {
    for (let k = 1; k <= d + 4 && opts.length < 4; k++) {
      if (k === d) continue;
      tryAdd(`${k}/${d}`);
    }
  }

  return fisherYatesShuffle(opts);
}

function generateFractionQuestion(fase, diff) {
  if (fase === 'fase-a') {
    const pool = [
      { display: 'Setengah dari 4 = ...', correct: '2', opts: ['1', '2', '3', '4'], tip: 'Setengah artinya dibagi 2 sama rata: 4 ÷ 2 = 2.' },
      { display: 'Setengah dari 6 = ...', correct: '3', opts: ['2', '3', '4', '5'], tip: 'Bagi 6 menjadi 2 bagian sama banyak: 6 ÷ 2 = 3.' },
      { display: 'Setengah dari 8 = ...', correct: '4', opts: ['2', '3', '4', '6'], tip: 'Setengah dari 8 adalah 8 ÷ 2 = 4.' },
      { display: 'Setengah dari 10 = ...', correct: '5', opts: ['4', '5', '6', '8'], tip: 'Setengah dari 10 adalah 10 ÷ 2 = 5.' },
      { display: 'Setengah dari 12 = ...', correct: '6', opts: ['4', '5', '6', '8'], tip: 'Bagi 12 sama rata ke 2 piring: masing-masing 6.' },
      { display: '1/2 + 1/2 = ...', correct: '1', opts: ['1', '2', '1/4', '2/4'], tip: 'Dua potongan setengah kue jika digabung menjadi 1 kue utuh!' },
      { display: '1/4 + 2/4 = ...', correct: '3/4', opts: ['3/4', '2/4', '3/8', '1/4'], tip: 'Penyebut sudah sama (4), tinggal jumlahkan pembilang: 1 + 2 = 3 → 3/4.' },
      { display: 'Seperempat dari 8 = ...', correct: '2', opts: ['1', '2', '4', '6'], tip: 'Seperempat artinya dibagi 4 sama rata: 8 ÷ 4 = 2.' },
      { display: 'Seperempat dari 12 = ...', correct: '3', opts: ['2', '3', '4', '6'], tip: 'Bagi 12 menjadi 4 bagian sama banyak: 12 ÷ 4 = 3.' },
    ];
    const picked = pickOne(diff === 'mudah' ? pool.slice(0, 6) : pool);
    return {
      display: picked.display,
      correct: picked.correct,
      options: fisherYatesShuffle(picked.opts),
      tip: picked.tip,
      speakText: picked.display.replace('= ...', 'sama dengan berapa?'),
      badge: '🍰 Pecahan Dasar',
      isCompactText: true,
      isStory: false,
    };
  }

  if (fase === 'fase-b') {
    const mode = pickOne(diff === 'mudah' ? ['equiv', 'addSame'] : ['equiv', 'addSame', 'subSame']);
    if (mode === 'equiv') {
      const bases = [
        [1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5],
      ];
      const [num, den] = pickOne(bases);
      const mult = randInt(2, diff === 'hebat' ? 5 : 3);
      const ansNum = num * mult;
      const newDen = den * mult;
      const opts = generateNumericDistractors(ansNum, 'add', num, mult).map(String);
      return {
        display: `${num}/${den} = .../${newDen}`,
        correct: String(ansNum),
        options: opts,
        tip: `Penyebut dikali ${mult} (${den} × ${mult} = ${newDen}), maka pembilang juga dikali ${mult}: ${num} × ${mult} = ${ansNum}.`,
        speakText: `Pecahan senilai: ${num} per ${den} sama dengan titik-titik per ${newDen}.`,
        badge: '🍰 Pecahan Senilai',
        isCompactText: false,
        isStory: false,
      };
    }
    if (mode === 'addSame') {
      const den = pickOne([4, 5, 6, 8, 10]);
      const n1 = randInt(1, den - 2);
      const n2 = randInt(1, den - n1);
      const sum = n1 + n2;
      const ansStr = sum === den ? '1' : `${sum}/${den}`;
      const rawCands = [
        `${Math.max(1, sum - 1)}/${den}`,
        `${sum + 1}/${den}`,
        `${sum}/${den * 2}`,
        `${Math.max(1, Math.abs(n1 - n2) || 1)}/${den}`,
        `${sum}/${den + 1}`,
      ];
      return {
        display: `${n1}/${den} + ${n2}/${den} = ...`,
        correct: ansStr,
        options: buildDistinctFractionOptions(ansStr, rawCands, den),
        tip: `Penyebut sama (${den}), jumlahkan pembilangnya saja: ${n1} + ${n2} = ${sum}${sum === den ? ' → 1 utuh!' : ` → ${sum}/${den}`}.`,
        speakText: `${n1} per ${den} ditambah ${n2} per ${den} sama dengan berapa?`,
        badge: '🍰 Jumlah Pecahan',
        isCompactText: false,
        isStory: false,
      };
    }
    const den = pickOne([5, 6, 8, 10]);
    const n1 = randInt(3, den - 1);
    const n2 = randInt(1, n1 - 1);
    const res = n1 - n2;
    const ansStr = `${res}/${den}`;
    const rawSubCands = [
      `${res + 1}/${den}`,
      `${Math.max(1, res - 1)}/${den}`,
      `${res}/${den * 2}`,
      `${n1 + n2}/${den}`,
      `${res + 2}/${den}`,
    ];
    return {
      display: `${n1}/${den} − ${n2}/${den} = ...`,
      correct: ansStr,
      options: buildDistinctFractionOptions(ansStr, rawSubCands, den),
      tip: `Penyebut sama (${den}), langsung kurangkan pembilangnya: ${n1} − ${n2} = ${res} → ${ansStr}.`,
      speakText: `${n1} per ${den} dikurangi ${n2} per ${den} sama dengan berapa?`,
      badge: '🍰 Kurang Pecahan',
      isCompactText: false,
      isStory: false,
    };
  }

  // Fase C (Kelas 5–6): Persen, pecahan berbeda penyebut, & pecahan dari bilangan
  const cPool = [
    { display: '1/2 = ... %', correct: '50%', opts: ['25%', '40%', '50%', '75%'], tip: 'Ubah penyebut ke 100: 1/2 × 50/50 = 50/100 = 50%.' },
    { display: '1/4 = ... %', correct: '25%', opts: ['20%', '25%', '40%', '50%'], tip: '100 ÷ 4 = 25, jadi 1/4 = 25%.' },
    { display: '3/4 = ... %', correct: '75%', opts: ['60%', '70%', '75%', '80%'], tip: '1/4 = 25%, maka 3/4 = 3 × 25% = 75%.' },
    { display: '2/5 = ... %', correct: '40%', opts: ['20%', '25%', '40%', '50%'], tip: 'Penyebut 5 dikali 20 jadi 100 → 2 × 20 = 40%.' },
    { display: '3/5 = ... %', correct: '60%', opts: ['35%', '50%', '60%', '65%'], tip: '1/5 = 20%, jadi 3/5 = 3 × 20% = 60%.' },
    { display: '1/2 + 1/4 = ...', correct: '3/4', opts: ['2/6', '2/4', '3/4', '5/4'], tip: 'Samakan penyebut ke 4: 1/2 = 2/4, lalu 2/4 + 1/4 = 3/4.' },
    { display: '3/4 − 1/2 = ...', correct: '1/4', opts: ['1/4', '1/2', '3/4', '1/8'], tip: 'Ubah 1/2 menjadi 2/4, lalu 3/4 − 2/4 = 1/4.' },
    { display: '1/3 + 1/6 = ...', correct: '3/6', opts: ['2/9', '2/6', '3/6', '4/6'], tip: 'Samakan penyebut ke 6: 1/3 = 2/6, lalu 2/6 + 1/6 = 3/6 (atau 1/2).' },
    { display: '2/3 + 1/6 = ...', correct: '5/6', opts: ['3/9', '3/6', '4/6', '5/6'], tip: 'Ubah 2/3 jadi 4/6, lalu 4/6 + 1/6 = 5/6.' },
    { display: '2/5 dari 25 = ...', correct: '10', opts: ['5', '10', '15', '20'], tip: 'Bagi dulu dengan penyebut (25 ÷ 5 = 5), lalu kali pembilang (5 × 2 = 10).' },
    { display: '3/4 dari 24 = ...', correct: '18', opts: ['12', '16', '18', '20'], tip: '24 ÷ 4 = 6, lalu 6 × 3 = 18.' },
    { display: '25% dari 80 = ...', correct: '20', opts: ['15', '20', '25', '40'], tip: '25% sama dengan 1/4. Jadi 80 ÷ 4 = 20!' },
  ];
  const picked = pickOne(diff === 'mudah' ? cPool.slice(0, 6) : cPool);
  return {
    display: picked.display,
    correct: picked.correct,
    options: fisherYatesShuffle(picked.opts),
    tip: picked.tip,
    speakText: picked.display.replace('= ...', 'sama dengan berapa?'),
    badge: '🍰 Pecahan & Persen',
    isCompactText: true,
    isStory: false,
  };
}

function generateTimeUnitQuestion(fase, diff) {
  if (fase === 'fase-a') {
    const startH = randInt(6, 9);
    const addH = randInt(1, 3);
    const endH = startH + addH;
    const pad = (n) => `${n < 10 ? '0' : ''}${n}.00`;
    const pool = [
      { display: '1 jam = ... menit', correct: '60 menit', opts: ['30 menit', '50 menit', '60 menit', '100 menit'], tip: 'Jarum panjang berputar 1 putaran penuh = 60 menit.' },
      { display: '1 minggu = ... hari', correct: '7 hari', opts: ['5 hari', '6 hari', '7 hari', '8 hari'], tip: 'Senin sampai Minggu berjumlah 7 hari.' },
      { display: '2 minggu = ... hari', correct: '14 hari', opts: ['10 hari', '12 hari', '14 hari', '16 hari'], tip: '1 minggu = 7 hari, jadi 2 × 7 = 14 hari.' },
      { display: '1 hari = ... jam', correct: '24 jam', opts: ['12 jam', '20 jam', '24 jam', '30 jam'], tip: 'Sehari semalam terdiri dari 12 jam siang + 12 jam malam = 24 jam.' },
      { display: '1 meter = ... cm', correct: '100 cm', opts: ['10 cm', '50 cm', '100 cm', '1.000 cm'], tip: 'Turun 2 tangga satuan panjang (m → dm → cm) dikali 100.' },
      {
        display: `Jam ${pad(startH)} + ${addH} jam = ...`,
        correct: pad(endH),
        opts: [pad(endH), pad(endH - 1), pad(endH + 1), pad(endH + 2)],
        tip: `Hitung maju ${addH} jam dari pukul ${pad(startH)} → pukul ${pad(endH)}.`,
      },
    ];
    const picked = pickOne(diff === 'mudah' ? pool.slice(0, 5) : pool);
    return {
      display: picked.display,
      correct: picked.correct,
      options: fisherYatesShuffle(picked.opts),
      tip: picked.tip,
      speakText: picked.display.replace('= ...', 'sama dengan berapa?'),
      badge: '⏰ Waktu & Satuan',
      isCompactText: true,
      isStory: false,
    };
  }

  if (fase === 'fase-b') {
    const kind = pickOne(['jamToMenit', 'mToCm', 'kgToGram', 'kmToM', 'jamPlusMenit']);
    if (kind === 'jamToMenit') {
      const h = randInt(2, diff === 'hebat' ? 6 : 4);
      const ans = h * 60;
      const opts = fisherYatesShuffle([ans, ans - 30, ans + 30, ans + 60]).map((v) => `${v} menit`);
      return {
        display: `${h} jam = ... menit`,
        correct: `${ans} menit`,
        options: opts,
        tip: `1 jam = 60 menit, jadi ${h} × 60 = ${ans} menit.`,
        speakText: `${h} jam sama dengan berapa menit?`,
        badge: '⏰ Konversi Waktu',
        isCompactText: true,
        isStory: false,
      };
    }
    if (kind === 'mToCm') {
      const m = randInt(2, diff === 'hebat' ? 12 : 7);
      const ans = m * 100;
      const opts = fisherYatesShuffle([ans, m * 10, ans + 100, Math.max(100, ans - 100)]).map((v) => `${v} cm`);
      return {
        display: `${m} m = ... cm`,
        correct: `${ans} cm`,
        options: opts,
        tip: `1 meter = 100 cm, tinggal tambah dua nol → ${ans} cm.`,
        speakText: `${m} meter sama dengan berapa sentimeter?`,
        badge: '📏 Satuan Panjang',
        isCompactText: true,
        isStory: false,
      };
    }
    if (kind === 'kgToGram') {
      const kg = randInt(2, diff === 'hebat' ? 8 : 5);
      const ans = kg * 1000;
      const fmt = (n) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} gram`;
      const opts = fisherYatesShuffle([ans, kg * 100, ans + 1000, Math.max(500, ans - 500)]).map(fmt);
      return {
        display: `${kg} kg = ... gram`,
        correct: fmt(ans),
        options: opts,
        tip: `1 kg = 1.000 gram, jadi ${kg} kg = ${fmt(ans)}.`,
        speakText: `${kg} kilogram sama dengan berapa gram?`,
        badge: '⚖️ Satuan Berat',
        isCompactText: true,
        isStory: false,
      };
    }
    if (kind === 'kmToM') {
      const km = randInt(2, 6);
      const ans = km * 1000;
      const fmt = (n) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} m`;
      const opts = fisherYatesShuffle([ans, km * 100, ans + 500, ans + 1000]).map(fmt);
      return {
        display: `${km} km = ... m`,
        correct: fmt(ans),
        options: opts,
        tip: `1 km = 1.000 m, jadi ${km} × 1.000 = ${fmt(ans)}.`,
        speakText: `${km} kilometer sama dengan berapa meter?`,
        badge: '📏 Satuan Jarak',
        isCompactText: true,
        isStory: false,
      };
    }
    const h = randInt(1, 3);
    const m = pickOne([15, 20, 30, 45]);
    const ans = h * 60 + m;
    const opts = fisherYatesShuffle([ans, ans + 15, ans - 15, ans + 30]).map((v) => `${v} menit`);
    return {
      display: `${h} jam ${m} menit = ... menit`,
      correct: `${ans} menit`,
      options: opts,
      tip: `Ubah jam dulu: ${h} × 60 = ${h * 60}, lalu tambah ${m} → ${ans} menit.`,
      speakText: `${h} jam ${m} menit sama dengan berapa menit?`,
      badge: '⏰ Waktu Campuran',
      isCompactText: true,
      isStory: false,
    };
  }

  // Fase C
  const cPool = [
    { display: '2,5 jam = ... menit', correct: '150 menit', opts: ['125 menit', '140 menit', '150 menit', '180 menit'], tip: '2 jam = 120 menit + 0,5 jam (30 menit) = 150 menit.' },
    { display: '3,5 jam = ... menit', correct: '210 menit', opts: ['180 menit', '195 menit', '210 menit', '225 menit'], tip: '3 × 60 = 180 menit, tambah 30 menit = 210 menit.' },
    { display: '1,5 km = ... m', correct: '1.500 m', opts: ['150 m', '1.050 m', '1.500 m', '15.000 m'], tip: '1,5 × 1.000 = 1.500 meter.' },
    { display: '2,5 kg = ... gram', correct: '2.500 gram', opts: ['250 gram', '2.050 gram', '2.500 gram', '25.000 gram'], tip: '2 kg = 2.000 gram + 0,5 kg (500 gram) = 2.500 gram.' },
    { display: '120 km dalam 2 jam = ...', correct: '60 km/jam', opts: ['40 km/jam', '50 km/jam', '60 km/jam', '80 km/jam'], tip: 'Kecepatan = Jarak ÷ Waktu → 120 ÷ 2 = 60 km/jam.' },
    { display: '180 km dalam 3 jam = ...', correct: '60 km/jam', opts: ['45 km/jam', '55 km/jam', '60 km/jam', '90 km/jam'], tip: 'Kecepatan = 180 ÷ 3 = 60 km/jam.' },
    { display: '2,5 liter = ... ml', correct: '2.500 ml', opts: ['250 ml', '2.050 ml', '2.500 ml', '5.000 ml'], tip: '1 liter = 1.000 ml, jadi 2,5 × 1.000 = 2.500 ml.' },
    { display: '240 menit = ... jam', correct: '4 jam', opts: ['3 jam', '4 jam', '5 jam', '6 jam'], tip: 'Bagi dengan 60: 240 ÷ 60 = 4 jam.' },
  ];
  const picked = pickOne(cPool);
  return {
    display: picked.display,
    correct: picked.correct,
    options: fisherYatesShuffle(picked.opts),
    tip: picked.tip,
    speakText: picked.display.replace('= ...', 'sama dengan berapa?'),
    badge: '⏰ Satuan & Kecepatan',
    isCompactText: true,
    isStory: false,
  };
}

function generateMoneyQuestion(fase, diff) {
  let display = '';
  let correctNum = 1000;
  let step = 500;
  let tip = '';
  let speakText = '';

  if (fase === 'fase-a') {
    step = 1000;
    if (Math.random() < 0.5) {
      const a = pickOne([1000, 2000, 3000, 4000, 5000]);
      const b = pickOne([1000, 2000, 3000, 5000]);
      correctNum = a + b;
      display = `${formatRupiah(a)} + ${formatRupiah(b)} = ...`;
      tip = `Jumlahkan ribuannya dulu: ${a / 1000} + ${b / 1000} = ${correctNum / 1000} ribu → ${formatRupiah(correctNum)}.`;
      speakText = `${a} rupiah ditambah ${b} rupiah sama dengan berapa?`;
    } else {
      const paid = pickOne(diff === 'mudah' ? [5000, 10000] : [10000, 15000]);
      const price = pickOne(paid === 5000 ? [2000, 3000, 4000] : [3000, 4000, 6000, 7000, 8000]);
      correctNum = paid - price;
      display = `Bayar ${formatRupiah(paid)}, beli ${formatRupiah(price)} → kembalian?`;
      tip = `Kurangkan uang bayar dengan harga: ${formatRupiah(paid)} − ${formatRupiah(price)} = ${formatRupiah(correctNum)}.`;
      speakText = `Bayar ${paid} rupiah, beli jajanan ${price} rupiah. Berapa kembaliannya?`;
    }
  } else if (fase === 'fase-b') {
    step = 500;
    if (Math.random() < 0.65) {
      const paid = pickOne(diff === 'mudah' ? [10000, 15000] : [10000, 20000, 25000]);
      const maxPrice = paid - 1500;
      const units = randInt(3, Math.floor(maxPrice / 500));
      const price = units * 500;
      correctNum = paid - price;
      display = `Bayar ${formatRupiah(paid)}, beli ${formatRupiah(price)} → kembalian?`;
      tip = `Hitung naik dari ${formatRupiah(price)} ke ${formatRupiah(paid)} → selisihnya ${formatRupiah(correctNum)}.`;
      speakText = `Bayar ${paid} rupiah, beli barang seharga ${price} rupiah. Berapa uang kembaliannya?`;
    } else {
      const qty = randInt(2, diff === 'hebat' ? 5 : 4);
      const unitPrice = pickOne([2500, 3000, 3500, 4000, 4500, 5000]);
      correctNum = qty * unitPrice;
      display = `${qty} buku @ ${formatRupiah(unitPrice)} = ...`;
      tip = `Kalikan jumlah dengan harga satuan: ${qty} × ${formatRupiah(unitPrice)} = ${formatRupiah(correctNum)}.`;
      speakText = `Membeli ${qty} buku dengan harga masing-masing ${unitPrice} rupiah. Berapa total harganya?`;
    }
  } else {
    step = 1000;
    const mode = pickOne(['change', 'multiChange', 'discount']);
    if (mode === 'discount') {
      const pct = pickOne([10, 20, 25, 50]);
      const base = pickOne([20000, 40000, 50000, 80000, 100000]);
      correctNum = (base * pct) / 100;
      display = `Diskon ${pct}% dari ${formatRupiah(base)} = ...`;
      tip = `Hitung ${pct}/100 × ${formatRupiah(base)} = ${formatRupiah(correctNum)}.`;
      speakText = `Berapakah potongan diskon ${pct} persen dari ${base} rupiah?`;
    } else if (mode === 'multiChange') {
      const qty = randInt(2, 3);
      const unitPrice = pickOne([7500, 8500, 12500, 14000, 15000]);
      const total = qty * unitPrice;
      const paid = total < 45000 ? 50000 : 100000;
      correctNum = paid - total;
      step = 500;
      display = `Bayar ${formatRupiah(paid)}, beli ${qty} × ${formatRupiah(unitPrice)} → kembalian?`;
      tip = `Hitung total belanja dulu: ${qty} × ${formatRupiah(unitPrice)} = ${formatRupiah(total)}, lalu ${formatRupiah(paid)} − ${formatRupiah(total)} = ${formatRupiah(correctNum)}.`;
      speakText = `Bayar ${paid} rupiah untuk membeli ${qty} barang seharga ${unitPrice} rupiah per buah. Berapa kembaliannya?`;
    } else {
      const paid = pickOne([50000, 100000]);
      const price = paid === 50000
        ? pickOne([23500, 27500, 31500, 34500, 38500])
        : pickOne([42500, 57500, 63500, 72500, 84500]);
      correctNum = paid - price;
      step = 500;
      display = `Bayar ${formatRupiah(paid)}, belanja ${formatRupiah(price)} → kembalian?`;
      tip = `Genapkan ${formatRupiah(price)} ke ribuan terdekat dulu, lalu lanjutkan sampai ${formatRupiah(paid)} → ${formatRupiah(correctNum)}.`;
      speakText = `Bayar ${paid} rupiah, belanja ${price} rupiah. Berapa kembaliannya?`;
    }
  }

  const optNums = new Set([correctNum]);
  const deltas = fisherYatesShuffle([-step, step, -step * 2, step * 2, -step * 3, step * 3, step * 4, 5000, -5000]);
  for (const d of deltas) {
    if (optNums.size >= 4) break;
    const val = correctNum + d;
    if (val > 0 && !optNums.has(val)) {
      optNums.add(val);
    }
  }
  let extra = step;
  while (optNums.size < 4) {
    if (!optNums.has(correctNum + extra)) optNums.add(correctNum + extra);
    extra += step;
  }

  return {
    display,
    correct: formatRupiah(correctNum),
    options: fisherYatesShuffle(Array.from(optNums)).map(formatRupiah),
    tip,
    speakText,
    badge: '💵 Uang Rupiah',
    isCompactText: true,
    isStory: false,
  };
}

function generateStoryQuestion(fase, diff) {
  const names = ['Budi', 'Siti', 'Raka', 'Nadia', 'Dina', 'Fajar', 'Lani', 'Tono'];
  const name = pickOne(names);

  if (fase === 'fase-a') {
    const isAdd = Math.random() < 0.55;
    if (isAdd) {
      const a = randInt(3, diff === 'mudah' ? 8 : 16);
      const b = randInt(2, diff === 'mudah' ? 7 : 12);
      const correct = a + b;
      const item = pickOne([
        { emoji: '🍎', noun: 'apel' },
        { emoji: '✏️', noun: 'pensil' },
        { emoji: '🎈', noun: 'balon' },
        { emoji: '🍪', noun: 'kue' },
      ]);
      const text = `${name} punya ${a} ${item.noun}, lalu diberi ${b} ${item.noun} lagi. Berapa jumlahnya sekarang?`;
      return {
        display: `${item.emoji} ${text}`,
        correct: String(correct),
        options: generateNumericDistractors(correct, 'add', a, b).map(String),
        tip: `Kata "diberi lagi" berarti ditambah: ${a} + ${b} = ${correct}.`,
        speakText: text,
        badge: '📖 Cerita Kilat',
        isCompactText: true,
        isStory: true,
      };
    }
    const diffVal = randInt(2, diff === 'mudah' ? 8 : 14);
    const b = randInt(2, diff === 'mudah' ? 6 : 10);
    const a = diffVal + b;
    const item = pickOne([
      { emoji: '🍊', noun: 'jeruk' },
      { emoji: '🐟', noun: 'ikan' },
      { emoji: '📚', noun: 'buku' },
      { emoji: '🌻', noun: 'bunga' },
    ]);
    const text = `${name} membawa ${a} ${item.noun}, lalu dibagikan ${b} ${item.noun} ke teman. Berapa sisanya?`;
    return {
      display: `${item.emoji} ${text}`,
      correct: String(diffVal),
      options: generateNumericDistractors(diffVal, 'sub', a, b).map(String),
      tip: `Kata "dibagikan / sisa" berarti dikurangi: ${a} − ${b} = ${diffVal}.`,
      speakText: text,
      badge: '📖 Cerita Kilat',
      isCompactText: true,
      isStory: true,
    };
  }

  if (fase === 'fase-b') {
    const isMul = Math.random() < 0.55;
    if (isMul) {
      const boxes = randInt(3, diff === 'hebat' ? 9 : 6);
      const each = randInt(3, diff === 'hebat' ? 9 : 7);
      const correct = boxes * each;
      const item = pickOne([
        { emoji: '📦', container: 'kotak', noun: 'pensil' },
        { emoji: '🚌', container: 'bus', noun: 'murid' },
        { emoji: '🍰', container: 'piring', noun: 'kue' },
      ]);
      const text = `Ada ${boxes} ${item.container}, masing-masing berisi ${each} ${item.noun}. Berapa total ${item.noun} semuanya?`;
      return {
        display: `${item.emoji} ${text}`,
        correct: String(correct),
        options: generateNumericDistractors(correct, 'mul', boxes, each).map(String),
        tip: `Kata "masing-masing berisi" berarti dikali: ${boxes} × ${each} = ${correct}.`,
        speakText: text,
        badge: '📖 Cerita Kilat',
        isCompactText: true,
        isStory: true,
      };
    }
    const groups = randInt(3, diff === 'hebat' ? 8 : 6);
    const each = randInt(3, diff === 'hebat' ? 10 : 7);
    const total = groups * each;
    const text = `Bu Guru membagikan ${total} buku sama rata kepada ${groups} kelompok. Tiap kelompok mendapat berapa buku?`;
    return {
      display: `📚 ${text}`,
      correct: String(each),
      options: generateNumericDistractors(each, 'div', total, groups).map(String),
      tip: `Kata "dibagikan sama rata" berarti dibagi: ${total} ÷ ${groups} = ${each}.`,
      speakText: text,
      badge: '📖 Cerita Kilat',
      isCompactText: true,
      isStory: true,
    };
  }

  // Fase C: 2-langkah cerita kontekstual
  const packs = randInt(3, diff === 'hebat' ? 8 : 5);
  const perPack = randInt(6, 12);
  const extra = randInt(4, 15);
  const isAdd = Math.random() < 0.55;
  const prod = packs * perPack;
  const correct = isAdd ? prod + extra : prod - extra;
  const text = isAdd
    ? `Koperasi sekolah punya ${packs} kardus berisi ${perPack} buku, lalu datang lagi ${extra} buku. Total buku sekarang?`
    : `${name} membeli ${packs} kotak berisi ${perPack} kue, lalu dimakan bersama ${extra} kue. Sisa kue sekarang?`;
  return {
    display: `${isAdd ? '🏫' : '🧁'} ${text}`,
    correct: String(correct),
    options: generateNumericDistractors(correct, 'composite', packs, perPack).map(String),
    tip: `Hitung perkalian dulu: ${packs} × ${perPack} = ${prod}, lalu ${isAdd ? `tambah ${extra}` : `kurangi ${extra}`} → ${correct}.`,
    speakText: text,
    badge: '📖 Cerita HOTS',
    isCompactText: true,
    isStory: true,
  };
}

function generateQuestion(op, fase, diff) {
  if (op === 'frac') return generateFractionQuestion(fase, diff);
  if (op === 'time') return generateTimeUnitQuestion(fase, diff);
  if (op === 'money') return generateMoneyQuestion(fase, diff);
  if (op === 'story') return generateStoryQuestion(fase, diff);
  return generateArithmeticQuestion(op, fase, diff);
}

// ════════════════════════════════════════════════════════════════════════════
// Inline SVG Race Cars (Tim Merah Turbo & Tim Biru Roket) + Nitro Flames
// ════════════════════════════════════════════════════════════════════════════

function renderRaceCarSvg(team, nitroActive) {
  const isRed = team === 'red';
  const bodyMain = isRed ? '#ef4444' : '#2563eb';
  const bodyDark = isRed ? '#991b1b' : '#1e3a8a';
  const canopy = isRed ? '#fecdd3' : '#bfdbfe';
  const stripe = isRed ? '#fde047' : '#38bdf8';
  const numberLabel = isRed ? '1' : '2';

  const nitroSvg = nitroActive
    ? `<g class="arcade-heartbeat" style="transform-origin:16px 20px;">
         <path d="M18 14 L2 20 L18 26 L12 20 Z" fill="#f97316"/>
         <path d="M18 16.5 L7 20 L18 23.5 Z" fill="#fef08a"/>
       </g>`
    : '';

  return `
    <svg viewBox="0 0 92 38" width="68" height="28" class="block drop-shadow-md" role="img" aria-label="${isRed ? 'Mobil Balap Tim Merah Turbo' : 'Mobil Balap Tim Biru Roket'}">
      ${nitroSvg}
      <!-- Sayap belakang -->
      <path d="M19 10 L27 10 L25 22 L17 22 Z" fill="${bodyDark}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>
      <!-- Bodi aerodinamis -->
      <path d="M22 22 L28 12 L58 12 L78 18 L86 22 L86 28 L22 28 Z" fill="${bodyMain}" stroke="${bodyDark}" stroke-width="2" stroke-linejoin="round"/>
      <!-- Garis balap -->
      <path d="M26 21 L76 21 L82 24 L26 24 Z" fill="${stripe}"/>
      <!-- Kokpit helm pembalap -->
      <path d="M36 13 L45 6 L60 6 L66 13 Z" fill="${canopy}" stroke="${bodyDark}" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="51" cy="10" r="3.4" fill="#ffffff" stroke="${bodyDark}" stroke-width="1.2"/>
      <!-- Nomor mobil -->
      <circle cx="43" cy="20" r="5" fill="#ffffff"/>
      <text x="43" y="23" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5" fill="${bodyDark}">${numberLabel}</text>
      <!-- Roda depan & belakang -->
      <circle cx="33" cy="29" r="6.5" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/>
      <circle cx="33" cy="29" r="2.6" fill="#cbd5e1"/>
      <circle cx="71" cy="29" r="6.5" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/>
      <circle cx="71" cy="29" r="2.6" fill="#cbd5e1"/>
    </svg>`;
}

// ════════════════════════════════════════════════════════════════════════════
// Core Game Flow & Multi-Touch / Keyboard Binding
// ════════════════════════════════════════════════════════════════════════════

function nextQuestion(team) {
  const q = generateQuestion(gameState.operation, gameState.fase, gameState.difficulty);
  gameState[team].currentQuestion = q;
  gameState[team].options = q.options;
  questionLocked[team] = false;
  renderTeamBoard(team);
}

function pulseTeamMascot(team, mood) {
  gameState[team].mood = mood;
  updateScoreHeader();
  if (mood !== 'idle' && mood !== 'combo') {
    scheduleMathTimeout(() => {
      if (!gameState.active || gameState.isPaused) return;
      gameState[team].mood = gameState[team].streak >= 3 ? 'combo' : 'idle';
      updateScoreHeader();
    }, 650);
  }
}

function handleAnswer(team, selectedValue, btnElement) {
  if (!gameState.active || gameState.isPaused || questionLocked[team]) return;

  // Debounce 150ms + lock per-soal agar 1 soal hanya bisa dinilai SEKALI
  const now = Date.now();
  if (now - gameState[team].lastTapTime < 150) return;
  gameState[team].lastTapTime = now;

  const current = gameState[team].currentQuestion;
  if (!current) return;

  const isCorrect = String(selectedValue) === String(current.correct);
  gameState[team].answered += 1;

  if (isCorrect) {
    questionLocked[team] = true;
    gameState[team].score += 1;
    gameState[team].correctCount += 1;
    gameState[team].streak += 1;
    if (gameState[team].streak > gameState[team].bestStreak) {
      gameState[team].bestStreak = gameState[team].streak;
    }

    const isNitro = gameState[team].streak >= 3;
    if (isNitro) {
      sfx.playCombo(gameState[team].streak);
      spawnBurst(btnElement, {
        kind: 'stars',
        count: 16,
        colors: team === 'red'
          ? ['#f43f5e', '#facc15', '#fb923c', '#ffffff']
          : ['#2563eb', '#38bdf8', '#facc15', '#ffffff'],
      });
      spawnFloatText(btnElement, '+1 🔥 NITRO!', { tone: 'combo' });
    } else {
      sfx.playCorrect();
      spawnBurst(btnElement, {
        kind: 'sparkles',
        count: 10,
        colors: ['#10b981', '#facc15', '#38bdf8'],
      });
      spawnFloatText(btnElement, '+1 ⭐', { tone: 'good' });
    }

    btnElement.classList.remove('arcade-btn-red', 'arcade-btn-blue');
    btnElement.classList.add('arcade-btn-emerald', 'arcade-pop');
    pulseTeamMascot(team, isNitro ? 'combo' : 'correct');

    if (gameState[team].score >= gameState.targetScore) {
      endGame(team);
      return;
    }

    scheduleMathTimeout(() => {
      if (!gameState.active) return;
      if (gameState.isPaused) {
        pendingNextQuestion[team] = true;
        return;
      }
      nextQuestion(team);
    }, 220);
  } else {
    sfx.playWrong();
    gameState[team].streak = 0;
    gameState[team].wrongCount += 1;

    if (
      gameState[team].wrongLog.length < 6 &&
      !gameState[team].wrongLog.some((item) => item.display === current.display)
    ) {
      gameState[team].wrongLog.push({
        display: current.display,
        correct: current.correct,
        tip: current.tip,
      });
    }

    spawnFloatText(btnElement, 'Ups, coba lagi!', { tone: 'oops' });
    btnElement.classList.add('arcade-wiggle');
    const prevFilter = btnElement.style.filter;
    btnElement.style.filter = 'brightness(0.78) saturate(1.2)';
    pulseTeamMascot(team, 'wrong');

    scheduleMathTimeout(() => {
      btnElement.classList.remove('arcade-wiggle');
      btnElement.style.filter = prevFilter;
    }, 400);
  }
}

function updateScoreHeader() {
  const redScoreEl = document.getElementById('math-red-score');
  const blueScoreEl = document.getElementById('math-blue-score');
  const redTargetEl = document.getElementById('math-red-target');
  const blueTargetEl = document.getElementById('math-blue-target');
  const redCarEl = document.getElementById('math-red-car');
  const blueCarEl = document.getElementById('math-blue-car');
  const redMascotEl = document.getElementById('math-red-mascot');
  const blueMascotEl = document.getElementById('math-blue-mascot');

  if (redScoreEl) redScoreEl.textContent = String(gameState.red.score);
  if (blueScoreEl) blueScoreEl.textContent = String(gameState.blue.score);
  if (redTargetEl) redTargetEl.textContent = `/ ${gameState.targetScore}`;
  if (blueTargetEl) blueTargetEl.textContent = `/ ${gameState.targetScore}`;

  const redPct = Math.min(100, Math.max(0, (gameState.red.score / gameState.targetScore) * 100));
  const bluePct = Math.min(100, Math.max(0, (gameState.blue.score / gameState.targetScore) * 100));

  // Smooth monotonic linear calc() without nested parens (safe across all IFP WebViews & zero 80% jump!)
  if (redCarEl) {
    const redLeftPct = (2 + 0.96 * redPct).toFixed(2);
    const redOffsetPx = (0.70 * redPct).toFixed(2);
    redCarEl.style.left = `calc(${redLeftPct}% - ${redOffsetPx}px)`;
    redCarEl.innerHTML = renderRaceCarSvg('red', gameState.red.streak >= 3);
  }
  if (blueCarEl) {
    const blueLeftPct = (2 + 0.96 * bluePct).toFixed(2);
    const blueOffsetPx = (0.70 * bluePct).toFixed(2);
    blueCarEl.style.left = `calc(${blueLeftPct}% - ${blueOffsetPx}px)`;
    blueCarEl.innerHTML = renderRaceCarSvg('blue', gameState.blue.streak >= 3);
  }

  if (redMascotEl) {
    redMascotEl.innerHTML = renderMascot(gameState.red.mood, { theme: 'garuda', size: 42 });
  }
  if (blueMascotEl) {
    blueMascotEl.innerHTML = renderMascot(gameState.blue.mood, { theme: 'astro', size: 42 });
  }
}

function renderTeamBoard(team) {
  const container = document.getElementById(`math-${team}-zone`);
  if (!container) return;

  const q = gameState[team].currentQuestion;
  if (!q) return;

  const isRed = team === 'red';
  const isNitro = gameState[team].streak >= 3;
  const teamBtnTone = isRed ? 'arcade-btn-red' : 'arcade-btn-blue';
  const teamBadgeTone = isRed
    ? 'bg-rose-100 text-rose-800 border-rose-300'
    : 'bg-blue-100 text-blue-800 border-blue-300';
  const cardBorderTone = isRed ? 'border-rose-300' : 'border-blue-300';

  const showSpeakBtn = Boolean(q.isStory || gameState.fase === 'fase-a');
  const questionFontStyle = q.isStory
    ? 'font-size: clamp(1.02rem, 2.5vh, 1.55rem); line-height: 1.3;'
    : q.isCompactText
      ? 'font-size: clamp(1.3rem, 3.8vh, 2.45rem); line-height: 1.18;'
      : 'font-size: clamp(2.2rem, 6.8vh, 4.8rem); line-height: 1.05;';

  const optionFontClass = q.isCompactText
    ? 'text-lg sm:text-2xl lg:text-3xl'
    : 'text-3xl sm:text-4xl lg:text-5xl xl:text-6xl';

  // DOM order puts .math-opt-btn grid FIRST (visually order-2) and question card SECOND (visually order-1)
  // so document.querySelector('#math-red-zone button') ALWAYS resolves to .math-opt-btn even when speak button is shown.
  container.innerHTML = `
    <div class="flex-1 flex flex-col justify-between gap-2 sm:gap-2.5 p-1.5 sm:p-2 h-full min-h-0 w-full overflow-hidden">

      <!-- 4 Tombol Pilihan Jawaban 3D Chunky (Visually Below Question via order-2) -->
      <div class="order-2 grid grid-cols-2 grid-rows-2 gap-2.5 sm:gap-3 w-full max-w-xl mx-auto flex-1 min-h-0 pb-2 touch-manipulation">
        ${q.options.map((opt) => `
          <button
            type="button"
            data-team="${team}"
            data-val="${escapeArcadeHtml(opt)}"
            data-pointerdown-only="true"
            data-keyboard-handled="true"
            class="math-opt-btn math-btn-${team} arcade-btn ${teamBtnTone} w-full h-full min-h-0 py-2 font-black ${optionFontClass} border-2 select-none cursor-pointer flex items-center justify-center text-center px-2 focus-visible:ring-4 focus-visible:ring-amber-400"
            style="touch-action: manipulation; min-height: 0; padding-top: 0.35rem; padding-bottom: 0.35rem;"
          >
            <span class="break-words leading-tight">${escapeArcadeHtml(opt)}</span>
          </button>
        `).join('')}
      </div>

      <!-- Kartu Soal Cerah Berkontras Tinggi (Visually On Top via order-1) -->
      <div class="order-1 arcade-card ${cardBorderTone} w-full max-w-xl mx-auto px-3.5 sm:px-5 py-2 sm:py-2.5 text-center shrink-0 flex flex-col items-center justify-center relative" style="background: #fffdf7;">
        <div class="w-full flex items-center justify-between gap-2 mb-1">
          <span class="arcade-pill border ${teamBadgeTone}">
            ${isRed ? '🔴 Tim Merah Turbo' : '🔵 Tim Biru Roket'}
          </span>
          <div class="flex items-center gap-1.5">
            ${isNitro ? `<span class="arcade-pill bg-amber-100 text-amber-900 border border-amber-400 arcade-pop">🔥 NITRO ${gameState[team].streak}x</span>` : `<span class="arcade-pill bg-slate-100 text-slate-700 border border-slate-200">${escapeArcadeHtml(q.badge)}</span>`}
            ${showSpeakBtn ? `
              <button
                type="button"
                class="arcade-speak-btn math-speak-btn"
                data-speak-text="${escapeArcadeHtml(q.speakText || q.display)}"
                aria-label="Bacakan soal untuk ${isRed ? 'Tim Merah' : 'Tim Biru'}"
                title="Bacakan soal"
                style="width:36px;height:36px;"
              >
                <i class="fas fa-volume-high text-sm" aria-hidden="true"></i>
              </button>
            ` : ''}
          </div>
        </div>

        <div class="arcade-display font-black text-slate-900 select-none py-1 break-words w-full" style="${questionFontStyle}">
          ${escapeArcadeHtml(q.display)}
        </div>

        <p class="text-xs font-bold text-slate-500 mt-0.5">
          Sentuh jawaban benar untuk memacu mobil balap!
        </p>
      </div>

    </div>
  `;

  const signal = mathAbortController?.signal;
  const listenerOpts = signal ? { signal } : undefined;

  container.querySelectorAll(`.math-btn-${team}`).forEach((btn) => {
    let handledByPointer = false;
    const trigger = () => {
      const val = btn.getAttribute('data-val') || '';
      handleAnswer(team, val, btn);
    };

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handledByPointer = true;
      trigger();
    }, listenerOpts);

    btn.addEventListener('click', () => {
      if (handledByPointer) {
        handledByPointer = false;
        return;
      }
      trigger();
    }, listenerOpts);

    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handledByPointer = false;
        trigger();
      }
    }, listenerOpts);
  });

  container.querySelectorAll('.math-speak-btn').forEach((speakBtn) => {
    speakBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const text = speakBtn.getAttribute('data-speak-text') || '';
      sfx.speakId(text, { force: true });
    }, listenerOpts);
  });
}

function getAccuracyPct(teamObj) {
  if (!teamObj || teamObj.answered <= 0) return 0;
  return Math.round((teamObj.correctCount / teamObj.answered) * 100);
}

function openTeacherPauseModal() {
  if (!gameState.active) return;
  const pauseOverlay = document.getElementById('math-pause-overlay');
  if (!pauseOverlay) return;

  gameState.isPaused = true;
  sfx.playClick();

  const qRed = gameState.red.currentQuestion;
  const qBlue = gameState.blue.currentQuestion;

  const questionText = qRed
    ? `🔴 Tim Merah: ${qRed.display}`
    : 'Sesi berhitung sedang dijeda.';
  const answerText = qRed
    ? `${qRed.correct}${qBlue ? `   |   🔵 Tim Biru (${qBlue.display}) = ${qBlue.correct}` : ''}`
    : '';
  const explanationText = qRed
    ? `Cara Cepat: ${qRed.tip}`
    : 'Guru dapat membimbing murid menghitung bersama sebelum lomba dilanjutkan.';
  const tipText = qBlue && qBlue.tip && qBlue.tip !== qRed?.tip
    ? `Trik soal Tim Biru: ${qBlue.tip}`
    : 'Ajak murid menyebutkan langkah hitung cepatnya dengan suara lantang!';

  pauseOverlay.innerHTML = renderTeacherDiscussModal({
    id: 'math-discuss-dialog',
    title: 'Mode Jeda & Bahas Cepat Guru',
    badge: `${FASE_CONFIG[gameState.fase]?.short || 'SD'} • ${OP_CONFIG[gameState.operation]?.name || 'Berhitung'}`,
    question: questionText,
    answer: answerText,
    explanation: explanationText,
    tip: tipText,
    speakText: qRed ? `${qRed.speakText || qRed.display}. Jawabannya ${qRed.correct}. ${qRed.tip}` : '',
    resumeId: 'btn-math-resume',
    resumeLabel: '▶ Lanjutkan Grand Prix',
  });
  pauseOverlay.classList.remove('hidden');

  const signal = mathAbortController?.signal;
  const listenerOpts = signal ? { signal } : undefined;

  const resumeBtn = document.getElementById('btn-math-resume');
  if (resumeBtn) {
    resumeBtn.addEventListener('click', () => {
      gameState.isPaused = false;
      pauseOverlay.classList.add('hidden');
      pauseOverlay.innerHTML = '';
      sfx.stopSpeech();
      sfx.playClick();
      (['red', 'blue']).forEach((team) => {
        if (!gameState.active) return;
        if (pendingNextQuestion[team]) {
          pendingNextQuestion[team] = false;
          nextQuestion(team);
        } else {
          gameState[team].mood = gameState[team].streak >= 3 ? 'combo' : 'idle';
        }
      });
      if (gameState.active) updateScoreHeader();
    }, listenerOpts);
  }

  pauseOverlay.querySelectorAll('[data-arcade-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = btn.getAttribute('data-arcade-speak') || '';
      sfx.speakId(text, { force: true });
    }, listenerOpts);
  });
}

function endGame(winnerTeam) {
  gameState.active = false;
  clearPendingMathTimeouts();
  sfx.playVictory();
  sfx.playCrowdCheer();
  launchConfetti();

  const modal = document.getElementById('math-winner-modal');
  const modalText = document.getElementById('math-winnerText');
  const isRed = winnerTeam === 'red';

  const faseLabel = FASE_CONFIG[gameState.fase]?.name || 'Fase B';
  const opLabel = OP_CONFIG[gameState.operation]?.name || 'Berhitung';
  const diffLabel = DIFF_CONFIG[gameState.difficulty]?.name || 'Standar';

  const redAcc = getAccuracyPct(gameState.red);
  const blueAcc = getAccuracyPct(gameState.blue);

  const podiumEntries = isRed
    ? [
        { rank: 1, name: 'Tim Merah Turbo', score: `${gameState.red.score} Poin`, color: '#ef4444', emoji: '🏎️' },
        { rank: 2, name: 'Tim Biru Roket', score: `${gameState.blue.score} Poin`, color: '#2563eb', emoji: '🚀' },
      ]
    : [
        { rank: 1, name: 'Tim Biru Roket', score: `${gameState.blue.score} Poin`, color: '#2563eb', emoji: '🚀' },
        { rank: 2, name: 'Tim Merah Turbo', score: `${gameState.red.score} Poin`, color: '#ef4444', emoji: '🏎️' },
      ];

  const statsHtml = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-2xl mx-auto">
      <div class="rounded-2xl bg-rose-50 border-2 border-rose-200 p-3.5">
        <div class="text-xs font-black uppercase tracking-wider text-rose-700 mb-1">🔴 Tim Merah Turbo</div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="bg-white rounded-xl p-2 border border-rose-100">
            <div class="text-xs text-slate-500 font-bold">Akurasi</div>
            <div class="arcade-display text-lg font-black text-rose-700">${redAcc}%</div>
          </div>
          <div class="bg-white rounded-xl p-2 border border-rose-100">
            <div class="text-xs text-slate-500 font-bold">Kombo</div>
            <div class="arcade-display text-lg font-black text-amber-600">${gameState.red.bestStreak}x</div>
          </div>
          <div class="bg-white rounded-xl p-2 border border-rose-100">
            <div class="text-xs text-slate-500 font-bold">Dijawab</div>
            <div class="arcade-display text-lg font-black text-slate-800">${gameState.red.answered}</div>
          </div>
        </div>
      </div>
      <div class="rounded-2xl bg-blue-50 border-2 border-blue-200 p-3.5">
        <div class="text-xs font-black uppercase tracking-wider text-blue-700 mb-1">🔵 Tim Biru Roket</div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="bg-white rounded-xl p-2 border border-blue-100">
            <div class="text-xs text-slate-500 font-bold">Akurasi</div>
            <div class="arcade-display text-lg font-black text-blue-700">${blueAcc}%</div>
          </div>
          <div class="bg-white rounded-xl p-2 border border-blue-100">
            <div class="text-xs text-slate-500 font-bold">Kombo</div>
            <div class="arcade-display text-lg font-black text-amber-600">${gameState.blue.bestStreak}x</div>
          </div>
          <div class="bg-white rounded-xl p-2 border border-blue-100">
            <div class="text-xs text-slate-500 font-bold">Dijawab</div>
            <div class="arcade-display text-lg font-black text-slate-800">${gameState.blue.answered}</div>
          </div>
        </div>
      </div>
    </div>
    <div class="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-slate-600">
      <span class="arcade-pill bg-white border-slate-200">${escapeArcadeHtml(faseLabel)}</span>
      <span class="arcade-pill bg-white border-slate-200">${escapeArcadeHtml(opLabel)}</span>
      <span class="arcade-pill bg-white border-slate-200">Tingkat ${escapeArcadeHtml(diffLabel)}</span>
    </div>
  `;

  const combinedWrong = [...gameState.red.wrongLog, ...gameState.blue.wrongLog].slice(0, 4);
  const reviewItems = combinedWrong.map((w) => ({
    question: w.display,
    answer: `Jawaban: ${w.correct} — ${w.tip}`,
  }));

  if (modal && modalText) {
    modalText.innerHTML = renderVictoryPodium({
      title: isRed ? '🏆 TIM MERAH TURBO JUARA!' : '🏆 TIM BIRU ROKET JUARA!',
      subtitle: `Berhasil menyentuh garis finis ${gameState.targetScore} poin terlebih dahulu!`,
      podium: podiumEntries,
      statsHtml,
      reviewItems,
      primaryBtnId: 'btn-math-play-again',
      primaryLabel: '🔄 Main Lagi',
      copyBtnId: 'btn-math-copy-summary',
      copyLabel: '📋 Salin Rekap Nilai',
    });
    modal.classList.remove('hidden');

    const signal = mathAbortController?.signal;
    const listenerOpts = signal ? { signal } : undefined;

    const btnAgain = document.getElementById('btn-math-play-again');
    if (btnAgain) {
      btnAgain.addEventListener('click', () => {
        sfx.playClick();
        modal.classList.add('hidden');
        startGame();
      }, listenerOpts);
    }

    const btnCopy = document.getElementById('btn-math-copy-summary');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        const wrongSummary = combinedWrong.length > 0
          ? `\nSoal Perlu Dibahas:\n${combinedWrong.map((w) => `- ${w.display} (Benar: ${w.correct})`).join('\n')}`
          : '\nSoal Perlu Dibahas: Tidak ada (Semua akurat!)';
        const text = [
          `🏆 Rekap Si Jago Berhitung IFP (${window.state?.settings?.nama_kkg || 'Portal KKG'})`,
          `Juara: ${isRed ? 'Tim Merah Turbo' : 'Tim Biru Roket'}`,
          `Jenjang: ${faseLabel} | Mode: ${opLabel} | Tingkat: ${diffLabel} | Target: ${gameState.targetScore} Poin`,
          `🔴 Tim Merah: ${gameState.red.score}/${gameState.targetScore} poin | Akurasi ${redAcc}% | Kombo terbaik ${gameState.red.bestStreak}x | Dijawab ${gameState.red.answered}`,
          `🔵 Tim Biru: ${gameState.blue.score}/${gameState.targetScore} poin | Akurasi ${blueAcc}% | Kombo terbaik ${gameState.blue.bestStreak}x | Dijawab ${gameState.blue.answered}`,
        ].join('\n') + wrongSummary;

        const showCopied = () => {
          btnCopy.textContent = '✅ Tersalin!';
          scheduleMathTimeout(() => {
            btnCopy.textContent = '📋 Salin Rekap Nilai';
          }, 2000);
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(showCopied).catch(() => {
            window.showToast?.('Gagal menyalin rekap ke clipboard.', 'error');
          });
        } else {
          window.showToast?.('Clipboard tidak tersedia di browser ini.', 'warning');
        }
      }, listenerOpts);
    }
  }
}

export function startGame() {
  clearPendingMathTimeouts();
  sfx.stopSpeech();
  cleanupArcadeFx();

  gameState.active = true;
  gameState.isPaused = false;
  questionLocked.red = false;
  questionLocked.blue = false;
  pendingNextQuestion.red = false;
  pendingNextQuestion.blue = false;
  gameState.red = createTeamState();
  gameState.blue = createTeamState();

  const modal = document.getElementById('math-winner-modal');
  if (modal) modal.classList.add('hidden');

  const pauseOverlay = document.getElementById('math-pause-overlay');
  if (pauseOverlay) {
    pauseOverlay.classList.add('hidden');
    pauseOverlay.innerHTML = '';
  }

  updateScoreHeader();
  nextQuestion('red');
  nextQuestion('blue');
}

export function renderMathDuel() {
  return `
    <div class="arcade-stage-day flex flex-col w-full h-full relative select-none overflow-y-auto md:overflow-hidden">

      <!-- TOP STADIUM HEADER: SCORE, CONTROLS & GRAND PRIX TRACK -->
      <div class="bg-white/95 backdrop-blur-md px-3 sm:px-5 py-1.5 border-b-2 border-sky-200 shadow-sm z-20 shrink-0">

        <!-- Baris 1: Skor Merah — Kontrol Numerasi — Skor Biru -->
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">

          <!-- Left: Tim Merah Score & Mascot -->
          <div class="flex items-center gap-2">
            <div id="math-red-mascot" class="shrink-0">
              ${renderMascot('idle', { theme: 'garuda', size: 42 })}
            </div>
            <div>
              <div class="text-xs font-black text-rose-600 uppercase tracking-wider leading-none">Tim Merah</div>
              <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 leading-none mt-0.5">
                <span id="math-red-score">0</span>
                <span id="math-red-target" class="text-xs font-bold text-slate-500">/ ${gameState.targetScore}</span>
              </div>
            </div>
          </div>

          <!-- Center: Selectors & Pause -->
          <div class="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            <select id="math-fase-select" aria-label="Pilih Fase Kurikulum Merdeka" class="bg-sky-50 text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-sky-200 font-extrabold cursor-pointer">
              <option value="fase-a">🌱 Fase A (Kls 1–2)</option>
              <option value="fase-b" selected>🌿 Fase B (Kls 3–4)</option>
              <option value="fase-c">🌳 Fase C (Kls 5–6)</option>
            </select>

            <select id="math-op-select" aria-label="Pilih Mode Numerasi" class="bg-amber-50 text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-amber-200 font-extrabold cursor-pointer">
              <option value="add">➕ Penjumlahan</option>
              <option value="sub">➖ Pengurangan</option>
              <option value="mul" selected>✖️ Perkalian</option>
              <option value="div">➗ Pembagian</option>
              <option value="mix">🔀 Campuran</option>
              <option value="frac">🍰 Pecahan Dasar & Senilai</option>
              <option value="time">⏰ Waktu & Satuan</option>
              <option value="money">💵 Uang Rupiah & Kembalian</option>
              <option value="story">📖 Soal Cerita Kilat</option>
            </select>

            <select id="math-diff-select" aria-label="Pilih Tingkat Kesulitan" class="bg-white text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-slate-200 font-extrabold cursor-pointer">
              <option value="mudah">🟢 Mudah</option>
              <option value="sedang" selected>🟡 Sedang</option>
              <option value="hebat">🔴 Hebat</option>
            </select>

            <select id="math-target-select" aria-label="Pilih Target Skor" class="bg-white text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-slate-200 font-extrabold cursor-pointer">
              <option value="10" selected>Target 10</option>
              <option value="15">Target 15</option>
              <option value="20">Target 20</option>
            </select>

            <button type="button" id="btn-math-pause" class="arcade-btn arcade-btn-amber arcade-btn-sm">
              <i class="fas fa-pause" aria-hidden="true"></i>
              <span>Jeda &amp; Bahas</span>
            </button>
          </div>

          <!-- Right: Tim Biru Score & Mascot -->
          <div class="flex items-center gap-2">
            <div class="text-right">
              <div class="text-xs font-black text-blue-600 uppercase tracking-wider leading-none">Tim Biru</div>
              <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 leading-none mt-0.5">
                <span id="math-blue-score">0</span>
                <span id="math-blue-target" class="text-xs font-bold text-slate-500">/ ${gameState.targetScore}</span>
              </div>
            </div>
            <div id="math-blue-mascot" class="shrink-0">
              ${renderMascot('idle', { theme: 'astro', size: 42 })}
            </div>
          </div>

        </div>

        <!-- Baris 2: Sirkuit Grand Prix Siang Cerah (Rumput Hijau + 2 Jalur Aspal Kompak + Garis Finis Kotak-Kotak) -->
        <div class="rounded-2xl p-1 border-2 border-emerald-500 shadow-inner relative overflow-hidden" style="background: linear-gradient(180deg, #4ade80 0%, #22c55e 100%);">
          <!-- Garis Finis Kotak-Kotak Kanan -->
          <div class="absolute top-1 bottom-1 right-1 w-6 rounded-r-xl z-10 flex items-center justify-center border-l-2 border-amber-300" style="background: repeating-conic-gradient(#0f172a 0% 25%, #ffffff 0% 50%) 50% / 12px 12px;">
            <span class="text-sm drop-shadow" aria-hidden="true">🏁</span>
          </div>

          <!-- Dua Jalur Aspal Kompak (h-9 -> adaptif hingga 44px pada 1080p) -->
          <div class="flex flex-col gap-1 pr-6">
            <!-- Jalur 1: Tim Merah Turbo -->
            <div class="h-9 rounded-xl relative overflow-hidden border-2 border-slate-600 flex items-center" style="height: clamp(2.25rem, 5.2vh, 2.75rem); background: linear-gradient(180deg, #334155 0%, #1e293b 100%);">
              <div class="absolute inset-x-3 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-amber-300/60 pointer-events-none"></div>
              <span class="absolute left-2.5 text-xs font-black text-rose-300/80 uppercase tracking-wider pointer-events-none">START</span>
              <div id="math-red-car" class="absolute top-1/2 -translate-y-1/2 flex items-center justify-center z-10" style="left: 2%; width: 68px; transition: left 360ms cubic-bezier(.22,1,.36,1);">
                ${renderRaceCarSvg('red', false)}
              </div>
            </div>

            <!-- Jalur 2: Tim Biru Roket -->
            <div class="h-9 rounded-xl relative overflow-hidden border-2 border-slate-600 flex items-center" style="height: clamp(2.25rem, 5.2vh, 2.75rem); background: linear-gradient(180deg, #334155 0%, #1e293b 100%);">
              <div class="absolute inset-x-3 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-sky-300/60 pointer-events-none"></div>
              <span class="absolute left-2.5 text-xs font-black text-sky-300/80 uppercase tracking-wider pointer-events-none">START</span>
              <div id="math-blue-car" class="absolute top-1/2 -translate-y-1/2 flex items-center justify-center z-10" style="left: 2%; width: 68px; transition: left 360ms cubic-bezier(.22,1,.36,1);">
                ${renderRaceCarSvg('blue', false)}
              </div>
            </div>
          </div>
        </div>

      </div>

      <!-- MAIN SPLIT-SCREEN ARENA (Fit-to-Screen IFP 72") -->
      <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 divide-y-2 md:divide-y-0 md:divide-x-2 divide-sky-200 relative overflow-y-auto md:overflow-hidden">
        <div id="math-red-zone" class="flex flex-col relative p-1 sm:p-2 h-full min-h-0 overflow-hidden" style="background: linear-gradient(180deg, #fff1f2 0%, #ffe4e6 100%);"></div>
        <div id="math-blue-zone" class="flex flex-col relative p-1 sm:p-2 h-full min-h-0 overflow-hidden" style="background: linear-gradient(180deg, #eff6ff 0%, #dbeafe 100%);"></div>

        <div class="arcade-display absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none hidden md:flex items-center justify-center w-12 h-12 rounded-full bg-amber-400 border-4 border-white text-slate-900 font-black text-sm shadow-lg z-10">
          VS
        </div>
      </div>

      <!-- TEACHER DISCUSS MODAL MOUNT -->
      <div id="math-pause-overlay" class="hidden"></div>

      <!-- BRIGHT VICTORY PODIUM OVERLAY -->
      <div id="math-winner-modal" class="fixed inset-0 bg-slate-950/65 backdrop-blur-sm z-50 flex items-center justify-center p-4 hidden overflow-y-auto">
        <div class="w-full max-w-3xl my-auto" id="math-winnerText"></div>
      </div>

    </div>
  `;
}

export function initMathDuel() {
  cleanupMathDuel();
  mathAbortController = typeof AbortController === 'function' ? new AbortController() : null;
  const listenerOpts = mathAbortController ? { signal: mathAbortController.signal } : undefined;

  const faseSelect = document.getElementById('math-fase-select');
  const opSelect = document.getElementById('math-op-select');
  const diffSelect = document.getElementById('math-diff-select');
  const targetSelect = document.getElementById('math-target-select');

  if (faseSelect) {
    faseSelect.value = gameState.fase;
    faseSelect.addEventListener('change', (e) => {
      gameState.fase = e.target.value;
      sfx.playClick();
      startGame();
    }, listenerOpts);
  }

  if (opSelect) {
    opSelect.value = gameState.operation;
    opSelect.addEventListener('change', (e) => {
      gameState.operation = e.target.value;
      sfx.playClick();
      startGame();
    }, listenerOpts);
  }

  if (diffSelect) {
    diffSelect.value = gameState.difficulty;
    diffSelect.addEventListener('change', (e) => {
      gameState.difficulty = e.target.value;
      sfx.playClick();
      startGame();
    }, listenerOpts);
  }

  if (targetSelect) {
    targetSelect.value = String(gameState.targetScore);
    targetSelect.addEventListener('change', (e) => {
      const nextTarget = parseInt(e.target.value, 10);
      if (Number.isFinite(nextTarget) && nextTarget > 0) {
        gameState.targetScore = nextTarget;
      }
      sfx.playClick();
      startGame();
    }, listenerOpts);
  }

  const pauseBtn = document.getElementById('btn-math-pause');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      openTeacherPauseModal();
    }, listenerOpts);
  }

  startGame();
}

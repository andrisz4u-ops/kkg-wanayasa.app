/**
 * Deterministic right-column ordering for Menjodohkan questions.
 * Ensures HTML canvas, Print/PDF, and DOCX export always display
 * the exact same shuffled A/B/C/... right column and matching answer key.
 */
export function buildMenjodohkanRightColumn(items) {
  const list = Array.isArray(items) ? items : [];
  const n = list.length;
  const indices = list.map((_, i) => i);

  let seed = 2166136261;
  for (let i = 0; i < n; i++) {
    const str = String(list[i]?.kunci ?? '');
    for (let j = 0; j < str.length; j++) {
      seed ^= str.charCodeAt(j);
      seed = Math.imul(seed, 16777619) >>> 0;
    }
    seed = (seed + i + 1) >>> 0;
  }

  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  if (n > 1 && indices.every((origIdx, pos) => origIdx === pos)) {
    indices.push(indices.shift());
  }

  const rightCol = indices.map((origIdx) => String(list[origIdx]?.kunci ?? ''));
  const letterByOriginalIndex = new Array(n);
  indices.forEach((origIdx, pos) => {
    letterByOriginalIndex[origIdx] = String.fromCharCode(65 + pos);
  });

  return { rightCol, letterByOriginalIndex };
}

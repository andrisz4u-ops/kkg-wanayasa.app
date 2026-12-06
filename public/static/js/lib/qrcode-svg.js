/**
 * Zero-dependency ISO/IEC 18004 QR Code SVG Generator (Versions 1–8, ECC-L, Byte Mode).
 * Used for offline-capable, privacy-preserving KKG certificate verification QR codes.
 */

const VERSION_SPECS_L = [
  null,
  { total: 26, ecPerBlock: 7, blocks: [19], align: [] },
  { total: 44, ecPerBlock: 10, blocks: [34], align: [6, 18] },
  { total: 70, ecPerBlock: 15, blocks: [55], align: [6, 22] },
  { total: 100, ecPerBlock: 20, blocks: [80], align: [6, 26] },
  { total: 134, ecPerBlock: 26, blocks: [108], align: [6, 30] },
  { total: 172, ecPerBlock: 18, blocks: [68, 68], align: [6, 34] },
  { total: 196, ecPerBlock: 20, blocks: [78, 78], align: [6, 22, 38] },
  { total: 242, ecPerBlock: 24, blocks: [97, 97], align: [6, 24, 42] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j++) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

function bchFormatBits(ecLevelBits, mask) {
  const data = (ecLevelBits << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function bchVersionBits(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

function placeFinder(grid, reserved, r0, c0) {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      grid[r][c] = inOuter && (onBorder || inCenter) ? 1 : 0;
      reserved[r][c] = 1;
    }
  }
}

function placeAlignment(grid, reserved, r0, c0) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      grid[r][c] = dark ? 1 : 0;
      reserved[r][c] = 1;
    }
  }
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function writeFormatAndVersion(grid, version, mask) {
  const size = grid.length;
  const fmt = bchFormatBits(0b01, mask); // ECC Level L = 01
  for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >> (14 - i)) & 1;
  grid[8][7] = (fmt >> 8) & 1;
  grid[8][8] = (fmt >> 7) & 1;
  grid[7][8] = (fmt >> 6) & 1;
  for (let i = 9; i < 15; i++) grid[14 - i][8] = (fmt >> (14 - i)) & 1;

  for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = (fmt >> i) & 1;
  for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = (fmt >> i) & 1;
  grid[size - 8][8] = 1;

  if (version >= 7) {
    const vBits = bchVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      grid[b][a] = bit;
      grid[a][b] = bit;
    }
  }
}

function penaltyScore(grid) {
  const n = grid.length;
  let score = 0;
  // N1: runs of >=5
  for (let r = 0; r < n; r++) {
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else runLen = 1;
    }
  }
  for (let c = 0; c < n; c++) {
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else runLen = 1;
    }
  }
  // N2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let version = 0;
  for (let v = 1; v <= 8; v++) {
    const dataCap = VERSION_SPECS_L[v].blocks.reduce((a, b) => a + b, 0);
    if (bytes.length + 2 <= dataCap) {
      version = v;
      break;
    }
  }
  if (!version) throw new Error('Data URL terlalu panjang untuk QR Code (maks 192 byte).');

  const spec = VERSION_SPECS_L[version];
  const dataCap = spec.blocks.reduce((a, b) => a + b, 0);

  // Bitstream: Mode 0100 (Byte), 8-bit length (v1-9), payload, terminator, pad bytes
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = dataCap * 8;
  const term = Math.min(4, maxBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(dataCap);
  for (let i = 0; i < bits.length / 8; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
    dataBytes[i] = v;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < dataCap; i++, p ^= 1) dataBytes[i] = pads[p];

  // Split blocks & interleave
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const bLen of spec.blocks) {
    const slice = dataBytes.subarray(offset, offset + bLen);
    offset += bLen;
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
  }
  const codewords = [];
  const maxDataLen = Math.max(...spec.blocks);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) codewords.push(blk[i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) codewords.push(blk[i]);
  }

  const size = version * 4 + 17;
  const baseGrid = Array.from({ length: size }, () => new Uint8Array(size));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  placeFinder(baseGrid, reserved, 0, 0);
  placeFinder(baseGrid, reserved, 0, size - 7);
  placeFinder(baseGrid, reserved, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    baseGrid[6][i] = i % 2 === 0 ? 1 : 0;
    reserved[6][i] = 1;
    baseGrid[i][6] = i % 2 === 0 ? 1 : 0;
    reserved[i][6] = 1;
  }

  // Alignment patterns
  const pts = spec.align;
  for (let i = 0; i < pts.length; i++) {
    for (let j = 0; j < pts.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === pts.length - 1) || (i === pts.length - 1 && j === 0)) continue;
      placeAlignment(baseGrid, reserved, pts[i], pts[j]);
    }
  }

  // Reserve format & version areas
  for (let i = 0; i < 9; i++) {
    reserved[8][i] = 1;
    reserved[i][8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = 1;
    reserved[size - 1 - i][8] = 1;
  }
  baseGrid[size - 8][8] = 1;
  reserved[size - 8][8] = 1;

  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      reserved[b][a] = 1;
      reserved[a][b] = 1;
    }
  }

  // Place data bits in upward/downward 2-col zig-zag
  const allBits = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) allBits.push((cw >> b) & 1);
  }
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!reserved[r][c]) {
          baseGrid[r][c] = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate 8 masks
  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const g = baseGrid.map(row => new Uint8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && maskBit(m, r, c)) g[r][c] ^= 1;
      }
    }
    writeFormatAndVersion(g, version, m);
    const sc = penaltyScore(g);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = g;
    }
  }

  return { version, size, modules: bestGrid };
}

export function generateQrSvg(text, { margin = 2, dark = '#0f172a', light = '#ffffff' } = {}) {
  const { size, modules } = encodeQrMatrix(text);
  const total = size + margin * 2;
  let path = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) path += `M${c + margin},${r + margin}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}

export function generateQrSvgDataUri(text, options = {}) {
  const svg = generateQrSvg(text, options);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

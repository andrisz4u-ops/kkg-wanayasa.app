import { escapeHtml } from '../../utils.js';

export function resolveRenderableImageSrc(image) {
  if (!image) return '';
  if (typeof image === 'string') {
    const s = image.trim();
    if (s.startsWith('data:image/svg+xml;utf8,')) {
      return 'data:image/svg+xml;charset=utf-8,' + s.slice('data:image/svg+xml;utf8,'.length);
    }
    return s;
  }
  if (image.svg && typeof image.svg === 'string' && image.svg.trim()) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(image.svg.trim())}`;
  }
  if (image.url && typeof image.url === 'string') {
    const u = image.url.trim();
    if (u.startsWith('data:image/svg+xml;utf8,')) {
      return 'data:image/svg+xml;charset=utf-8,' + u.slice('data:image/svg+xml;utf8,'.length);
    }
    return u;
  }
  return '';
}

// Deteksi apakah teks mengandung karakter Aksara Sunda (Unicode blok U+1B80–U+1BBF)
export function containsSundaneseScript(text) {
  if (!text) return false;
  return /[\u1B80-\u1BBF\u1CC0-\u1CCF]/.test(text);
}

// Bersihkan segala artefak sisa prompt, visual_stimulus, gambar_keyword dari naskah soal
export function cleanPromptDebris(text) {
  if (!text) return '';
  let s = String(text);

  // 1. Hapus tag kurung siku prompt: [gambar: ...], [image: ...], [visual_stimulus: ...], [diagram: ...], dsb.
  s = s.replace(/\[(?:visual_stimulus|stimulus|visual|gambar|foto|diagram|ilustrasi|deskripsi|keterangan|bagan|tabel|grafik|ikon|svg|catatan|instruksi|prompt|image|picture|photo|figure|illustration|chart|graph)[^\]]*\]\s*:?\s*/gi, '');

  // 2. Hapus blok visual_stimulus { ... } (balanced brace counting)
  let safetyCounter = 0;
  while (safetyCounter++ < 20) {
    const match = s.match(/visual_stimulus\s*:?\s*\{/i);
    if (!match || match.index === undefined) break;

    const startIdx = match.index;
    const braceStart = s.indexOf('{', startIdx);
    let depth = 0;
    let endIdx = -1;

    for (let i = braceStart; i < s.length; i++) {
      if (s[i] === '{') depth++;
      else if (s[i] === '}') {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }

    if (endIdx !== -1) {
      const pre = s.substring(0, startIdx);
      let post = s.substring(endIdx + 1);
      if (pre.endsWith('\n') && post.startsWith('\n')) {
        post = post.substring(1);
      }
      s = pre + post;
    } else {
      const newlineIdx = s.indexOf('\n', startIdx);
      if (newlineIdx !== -1) {
        s = s.substring(0, startIdx) + s.substring(newlineIdx);
      } else {
        s = s.substring(0, startIdx);
      }
      break;
    }
  }

  // 3. Hapus objek JSON stimulus mandiri yang bocor di naskah soal
  safetyCounter = 0;
  while (safetyCounter++ < 20) {
    const match = s.match(/\{\s*"type"\s*:\s*"[a-zA-Z0-9_-]+"/i);
    if (!match || match.index === undefined) break;

    const startIdx = match.index;
    let depth = 0;
    let endIdx = -1;

    for (let i = startIdx; i < s.length; i++) {
      if (s[i] === '{') depth++;
      else if (s[i] === '}') {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }

    if (endIdx !== -1) {
      const pre = s.substring(0, startIdx);
      let post = s.substring(endIdx + 1);
      if (pre.endsWith('\n') && post.startsWith('\n')) {
        post = post.substring(1);
      }
      s = pre + post;
    } else {
      break;
    }
  }

  // 4. Bersihkan sisa-sisa keyword prompt baris tunggal
  s = s.replace(/^[ \t]*visual_stimulus\s*:?[^\n\r]*\r?\n?/gim, '');
  s = s.replace(/visual_stimulus\s*:[^\n\r]*/gi, '');
  s = s.replace(/^[ \t]*gambar_keyword\s*:?[^\n\r]*\r?\n?/gim, '');
  s = s.replace(/gambar_keyword\s*:[^\n\r]*/gi, '');
  s = s.replace(/^[ \t]*gambar_prompt_en\s*:?[^\n\r]*\r?\n?/gim, '');
  s = s.replace(/gambar_prompt_en\s*:[^\n\r]*/gi, '');

  // 5. Bersihkan titik dua yatim di awal baris akibat tag prompt yang terhapus
  s = s.replace(/^[ \t]*:[ \t]*/gm, '');

  // 6. Bersihkan spasi horizontal berlebih dan baris kosong berlebih
  s = s.replace(/[ \t]+/g, ' ');
  s = s.replace(/\n\s*\n\s*\n+/g, '\n\n').trim();

  return s;
}

const QUESTION_LEAD_IN_REGEX = /^(?:berdasarkan|dari tabel|dari data|kesimpulan|simpulan|pernyataan|manakah|tentukan|sesuai data|analisislah|prediksi|hubungan antara)/i;

// Normalisasi teks soal agar tabel (Markdown, tabel titik dua, maupun spasi tabular) terformat rapi
export function normalizeSoalMarkdown(text) {
  if (!text) return '';
  let clean = cleanPromptDebris(text);

  clean = clean.replace(/([^\n|]+?)\s*:\s*(\|.+)/g, '$1:\n$2');
  clean = clean.replace(/([^\n|]+?[!.:])\s*(\|[ \t]*[^-\s|][^|]*\|)/g, '$1\n$2');
  clean = clean.replace(/(\|(?:\s*[^|\r\n]+\s*\|)+)\s*([A-Za-z0-9][^|\r\n]{10,}(?:berdasarkan|dari tabel|dari data|kesimpulan|simpulan|pernyataan|manakah|tentukan|sesuai data|adalah|berikut)[^|\r\n]*?)\|?\s*$/gmi, '$1\n$2');
  clean = clean.replace(/(?<=\|)\s{1,4}(?=\|)/g, '\n');

  const rawLines = clean.split(/\r?\n/);
  const normalizedLines = [];

  for (let rawLine of rawLines) {
    let line = rawLine.trim();
    if (!line) continue;

    if (line.includes('|')) {
      const singleCellMatch = line.match(/^\|\s*([^|\r\n]+?)\s*\|$/);
      if (singleCellMatch && (QUESTION_LEAD_IN_REGEX.test(singleCellMatch[1].trim()) || (singleCellMatch[1].trim().length > 30 && /[.?!…:]$/.test(singleCellMatch[1].trim())))) {
        normalizedLines.push(singleCellMatch[1].trim());
        continue;
      }
      const firstPipe = line.indexOf('|');
      const colonIdx = line.indexOf(':');
      if (colonIdx !== -1 && colonIdx < firstPipe) {
        line = line.replace(/\s*:\s*/, ' | ');
      }
      if (!line.startsWith('|')) line = '| ' + line;
      if (!line.endsWith('|')) line = line + ' |';
      normalizedLines.push(line);
    } else {
      normalizedLines.push(line);
    }
  }

  const outLines = [];
  let spaceTableCandidates = [];

  function flushSpaceCandidates() {
    if (spaceTableCandidates.length >= 2) {
      const colCounts = spaceTableCandidates.map(r => r.length);
      const firstCol = colCounts[0];
      const isConsistent = colCounts.every(c => c === firstCol && c >= 2);
      if (isConsistent) {
        outLines.push('| ' + spaceTableCandidates[0].join(' | ') + ' |');
        outLines.push('| ' + spaceTableCandidates[0].map(() => '---').join(' | ') + ' |');
        for (let k = 1; k < spaceTableCandidates.length; k++) {
          outLines.push('| ' + spaceTableCandidates[k].join(' | ') + ' |');
        }
        spaceTableCandidates = [];
        return;
      }
    }
    for (const raw of spaceTableCandidates) {
      outLines.push(raw.join('    '));
    }
    spaceTableCandidates = [];
  }

  for (const line of normalizedLines) {
    if (line.startsWith('|')) {
      flushSpaceCandidates();
      outLines.push(line);
      continue;
    }

    const cells = line.split(/\t|\s{2,}/).map(c => c.trim()).filter(Boolean);
    const isSentence = /[.?!]$/.test(line) || /^\d+\.\s/.test(line) || cells.length < 2 || line.length > 140;

    if (!isSentence && cells.length >= 2) {
      spaceTableCandidates.push(cells);
    } else {
      flushSpaceCandidates();
      outLines.push(line);
    }
  }
  flushSpaceCandidates();

  return outLines.join('\n');
}

// Format teks soal dan render Markdown table secara rapi dan proporsional
export function formatSoalText(text) {
  if (!text) return '';
  const normalizedText = normalizeSoalMarkdown(text);
  const lines = normalizedText.split('\n');
  const resultBlocks = [];
  let tableLines = [];

  const isTableDivider = (line) => {
    const trimmed = line.trim();
    return /^[:\s\-|]+$/.test(trimmed) && trimmed.includes('-') && (trimmed.includes('|') || trimmed.includes('+'));
  };

  const isPossibleTableRow = (line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && (trimmed.includes('|') || isTableDivider(trimmed));
  };

  const parseTableRow = (line) => {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.substring(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.substring(0, trimmed.length - 1);
    return trimmed.split('|').map(c => c.trim());
  };

  const flushTable = () => {
    if (tableLines.length === 0) return;
    const hasDivider = tableLines.some(l => isTableDivider(l));
    if (!hasDivider && tableLines.length < 2) {
      for (const rawLine of tableLines) {
        if (rawLine.trim().length > 0) {
          resultBlocks.push(`<div style="line-height:1.45; margin-bottom:4px;">${escapeHtml(rawLine)}</div>`);
        }
      }
      tableLines = [];
      return;
    }

    const rows = tableLines
      .filter(l => !isTableDivider(l))
      .map(parseTableRow)
      .filter(row => row.length > 0);

    if (rows.length > 0) {
      const header = rows[0];
      const rawDataRows = rows.slice(1);
      const expectedCols = header.length;
      const dataRows = [];
      let trailingQuestionText = '';

      for (const row of rawDataRows) {
        if (row.length > expectedCols) {
          const extra = row.slice(expectedCols).join(' ').trim();
          if (extra) {
            trailingQuestionText = trailingQuestionText ? `${trailingQuestionText} ${extra}` : extra;
          }
          dataRows.push(row.slice(0, expectedCols));
        } else if (row.length === 1 && (QUESTION_LEAD_IN_REGEX.test(row[0]) || row[0].length > 25)) {
          trailingQuestionText = trailingQuestionText ? `${trailingQuestionText} ${row[0]}` : row[0];
        } else {
          dataRows.push(row);
        }
      }

      const colCount = Math.max(expectedCols, ...(dataRows.length ? dataRows.map(r => r.length) : [expectedCols]));
      const fontSize = colCount >= 6 ? '9pt' : '10pt';
      const cellPad = colCount >= 6 ? '4px 8px' : '5px 12px';

      let tableHtml = `<div class="soal-table-container" style="margin: 8px 0 12px 0; padding: 0; clear: both; overflow-x: auto;"><table class="soal-inner-table" style="border-collapse: collapse; border: 1.5px solid #334155; font-size: ${fontSize}; width: auto; min-width: 260px; max-width: 100%; margin: 0;">`;
      tableHtml += `<thead style="background-color: #f1f5f9; font-weight: bold;"><tr>`;
      header.forEach(h => {
        tableHtml += `<th style="border: 1px solid #475569; padding: ${cellPad}; text-align: center; vertical-align: middle;">${escapeHtml(h)}</th>`;
      });
      tableHtml += `</tr></thead><tbody>`;
      dataRows.forEach((r, rIdx) => {
        const bg = rIdx % 2 === 1 ? 'background-color: #f8fafc;' : 'background-color: #ffffff;';
        tableHtml += `<tr style="${bg}">`;
        r.forEach((c, idx) => {
          const isNum = /^\d+([.,]\d+)?\s*(°C|%|cm|m|kg|g|km|menit|detik|jam|Rp)?$/i.test(c) || (idx === 0 && /^\d+$/.test(c));
          tableHtml += `<td style="border: 1px solid #475569; padding: ${cellPad}; text-align: ${isNum ? 'center' : 'left'}; vertical-align: middle;">${escapeHtml(c)}</td>`;
        });
        tableHtml += `</tr>`;
      });
      tableHtml += `</tbody></table></div>`;
      resultBlocks.push(tableHtml);
      if (trailingQuestionText) {
        resultBlocks.push(`<div style="line-height:1.45; margin:8px 0 6px 0; font-weight:normal;">${escapeHtml(trailingQuestionText)}</div>`);
      }
    }
    tableLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (isPossibleTableRow(trimmed)) {
      tableLines.push(trimmed);
    } else {
      flushTable();
      if (trimmed.length > 0) {
        resultBlocks.push(`<div style="line-height:1.45; margin-bottom:4px;">${escapeHtml(line)}</div>`);
      }
    }
  }
  flushTable();

  return resultBlocks.join('');
}

// Cek seluruh canvas HTML apakah ada Aksara Sunda
export function hasSundaneseInCanvas(canvasEl) {
  return containsSundaneseScript(canvasEl?.textContent || '');
}

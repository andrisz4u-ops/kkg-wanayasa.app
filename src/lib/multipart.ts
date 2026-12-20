import { UPLOAD_CONFIG } from './upload';
import { copyBytesToArrayBuffer } from './binary';

export const MULTIPART_OVERHEAD_LIMIT = 64 * 1024;

function findBytes(source: Uint8Array, pattern: Uint8Array, start: number): number {
  const prefix = new Uint32Array(pattern.length);
  for (let i = 1, matched = 0; i < pattern.length; i++) {
    while (matched > 0 && pattern[i] !== pattern[matched]) matched = prefix[matched - 1];
    if (pattern[i] === pattern[matched]) matched++;
    prefix[i] = matched;
  }
  for (let i = start, matched = 0; i < source.length; i++) {
    while (matched > 0 && source[i] !== pattern[matched]) matched = prefix[matched - 1];
    if (source[i] === pattern[matched]) matched++;
    if (matched === pattern.length) return i - pattern.length + 1;
  }
  return -1;
}

function decodeMultipart(bytes: Uint8Array, boundary: string): FormData {
  const form = new FormData();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const opening = encoder.encode(`--${boundary}\r\n`);
  const delimiter = encoder.encode(`\r\n--${boundary}`);
  const separator = encoder.encode('\r\n\r\n');
  if (findBytes(bytes, opening, 0) !== 0) throw new TypeError('Malformed multipart opening boundary');
  let cursor = opening.length;

  while (cursor < bytes.length) {
    const headerEnd = findBytes(bytes, separator, cursor);
    if (headerEnd < 0) throw new TypeError('Malformed multipart headers');
    const headerText = decoder.decode(bytes.subarray(cursor, headerEnd));
    const disposition = /^content-disposition:\s*form-data;([^\r\n]*)/im.exec(headerText)?.[1];
    const name = /(?:^|;)\s*name="([^"\r\n]*)"/i.exec(disposition || '')?.[1];
    if (!name) throw new TypeError('Multipart part name is missing');
    const filename = /(?:^|;)\s*filename="([^"\r\n]*)"/i.exec(disposition || '')?.[1];
    const mime = /^content-type:\s*([^\r\n]+)/im.exec(headerText)?.[1]?.trim() || 'application/octet-stream';
    const contentStart = headerEnd + separator.length;
    let contentEnd = -1;
    let nextCursor = -1;
    let closing = false;
    for (let candidate = findBytes(bytes, delimiter, contentStart); candidate >= 0; candidate = findBytes(bytes, delimiter, candidate + delimiter.length)) {
      const suffix = candidate + delimiter.length;
      if (bytes[suffix] === 13 && bytes[suffix + 1] === 10) {
        contentEnd = candidate;
        nextCursor = suffix + 2;
        break;
      }
      if (bytes[suffix] === 45 && bytes[suffix + 1] === 45 &&
        (suffix + 2 === bytes.length || (bytes[suffix + 2] === 13 && bytes[suffix + 3] === 10))) {
        contentEnd = candidate;
        nextCursor = suffix + 2;
        if (bytes[nextCursor] === 13) nextCursor += 2;
        closing = true;
        break;
      }
    }
    if (contentEnd < 0) throw new TypeError('Multipart closing boundary is missing');
    const content = bytes.subarray(contentStart, contentEnd);
    if (filename !== undefined) form.append(name, new File([copyBytesToArrayBuffer(content)], filename, { type: mime }));
    else form.append(name, decoder.decode(content));
    cursor = nextCursor;
    if (closing) {
      if (cursor !== bytes.length) throw new TypeError('Unexpected data after multipart closing boundary');
      return form;
    }
  }
  throw new TypeError('Multipart closing boundary is missing');
}

export async function parseBoundedMultipart(
  request: Request,
  maxFileBytes: number = UPLOAD_CONFIG.maxFileSize
): Promise<FormData> {
  const maxBytes = maxFileBytes + MULTIPART_OVERHEAD_LIMIT;
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Multipart request body is missing');

  const chunks: Uint8Array[] = [];
  let total = 0;
  let exceeded = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      // Do not cancel the in-process request stream: Node 24's undici
      // producer may enqueue after cancellation and raise ERR_INVALID_STATE.
      if (total > maxBytes) {
        exceeded = true;
        continue;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (exceeded) throw new RangeError('Multipart request exceeds size limit');

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const contentType = request.headers.get('content-type');
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) {
    throw new TypeError('Expected multipart form data');
  }
  const boundary = /(?:^|;)\s*boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType)?.slice(1).find(Boolean)?.trim();
  if (!boundary || !/^[-0-9A-Za-z'()+_,./:=?]{1,70}$/.test(boundary)) {
    throw new TypeError('Multipart boundary is invalid');
  }
  return decodeMultipart(bytes, boundary);
}

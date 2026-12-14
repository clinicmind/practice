/**
 * Reads the text out of a file the student picks, entirely in the browser. The file itself is never
 * sent anywhere: only the text that comes out of it goes into the box, where it is checked like
 * anything typed. Word files are opened here (a .docx is a zip with word/document.xml in it); only
 * the visible body text is taken, so the author name, tracked deletions, comments and other
 * metadata inside the file are left behind.
 */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export type ImportError = 'type' | 'size' | 'read' | 'empty';
export type ImportResult = { ok: true; text: string } | { ok: false; error: ImportError };

/** Blob.arrayBuffer where it exists; FileReader otherwise (older browsers, and the test DOM). */
function bytesOf(file: Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(file);
  });
}

const extOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';

export async function importText(file: File): Promise<ImportResult> {
  const ext = extOf(file.name);
  if (!['docx', 'txt', 'md'].includes(ext)) return { ok: false, error: 'type' };
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: 'size' };
  let text: string;
  try {
    const bytes = new Uint8Array(await bytesOf(file));
    text = ext === 'docx' ? docxText(await unzipEntry(bytes, 'word/document.xml')) : new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');
  } catch {
    return { ok: false, error: 'read' };
  }
  text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return text ? { ok: true, text } : { ok: false, error: 'empty' };
}

/** One entry of a zip, by name, from the central directory. Stored or deflated only. */
export async function unzipEntry(zip: Uint8Array, name: string): Promise<string> {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65_535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad directory');
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const entry = dec.decode(zip.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (entry !== name) continue;
    if (dv.getUint32(local, true) !== 0x04034b50) throw new Error('bad entry');
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = zip.subarray(start, start + size);
    if (method === 0) return dec.decode(data);
    if (method !== 8) throw new Error('unsupported compression');
    const stream = new Blob([data.slice().buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return dec.decode(await new Response(stream).arrayBuffer());
  }
  throw new Error('entry not found');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e] ?? m);

/** The visible text of word/document.xml: one line per paragraph. Deleted (tracked) text is skipped. */
export function docxText(xml: string): string {
  const body = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '');
  const out: string[] = [];
  for (const para of body.split(/<\/w:p>/)) {
    let line = '';
    for (const m of para.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>/g)) {
      if (m[1] !== undefined) line += unescapeXml(m[1]);
      else line += m[0] === '<w:tab/>' ? '\t' : '\n';
    }
    out.push(line);
  }
  return out.join('\n');
}

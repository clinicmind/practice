// @vitest-environment node
import { deflateRawSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { docxText, importText, MAX_IMPORT_BYTES, unzipEntry } from './importText';

// Builds a minimal zip in memory. All content is fictional.
function zip(entries: Record<string, string>, deflate = true): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const dirs: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameB = enc.encode(name);
    const raw = enc.encode(content);
    const data = deflate ? new Uint8Array(deflateRawSync(raw)) : raw;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(8, deflate ? 8 : 0, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, nameB.length, true);
    const local = new Uint8Array([...new Uint8Array(lh.buffer), ...nameB, ...data]);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(10, deflate ? 8 : 0, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, nameB.length, true); ch.setUint32(42, offset, true);
    dirs.push(new Uint8Array([...new Uint8Array(ch.buffer), ...nameB]));
    locals.push(local);
    offset += local.length;
  }
  const dirLen = dirs.reduce((n, d) => n + d.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, dirs.length, true); end.setUint16(10, dirs.length, true);
  end.setUint32(12, dirLen, true); end.setUint32(16, offset, true);
  return new Uint8Array([...locals.flatMap((l) => [...l]), ...dirs.flatMap((d) => [...d]), ...new Uint8Array(end.buffer)]);
}

const DOC = `<?xml version="1.0"?><w:document><w:body>
<w:p><w:r><w:t>第一段：個案 A 準時到達。</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Second </w:t></w:r><w:r><w:t>line &amp; more</w:t></w:r><w:r><w:tab/><w:t>tabbed</w:t></w:r></w:p>
<w:p><w:del w:author="Fictional Author"><w:r><w:delText>deleted words</w:delText></w:r></w:del><w:r><w:t>kept</w:t></w:r></w:p>
</w:body></w:document>`;
const CORE = '<cp:coreProperties><dc:creator>Fictional Author</dc:creator></cp:coreProperties>';
const file = (bytes: Uint8Array | string, name: string) => new File([typeof bytes === 'string' ? bytes : bytes.slice().buffer as ArrayBuffer], name);

describe('docx', () => {
  test('paragraphs become lines; entities, tabs and Chinese survive; tracked deletions are dropped', () => {
    expect(docxText(DOC).trim().split('\n').filter(Boolean)).toEqual(['第一段：個案 A 準時到達。', 'Second line & more\ttabbed', 'kept']);
  });
  test('reads word/document.xml from a deflated or stored zip', async () => {
    for (const deflate of [true, false]) {
      expect(await unzipEntry(zip({ 'docProps/core.xml': CORE, 'word/document.xml': DOC }, deflate), 'word/document.xml')).toBe(DOC);
    }
  });
  test('importing a .docx takes the body text only: the author in the file properties never appears', async () => {
    const r = await importText(file(zip({ 'docProps/core.xml': CORE, 'word/document.xml': DOC }), 'notes.docx'));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.text).toContain('個案 A 準時到達');
      expect(r.text).not.toContain('Fictional Author');
      expect(r.text).not.toContain('deleted words');
    }
  });
});

describe('importText', () => {
  test('.txt and .md are read as UTF-8, without a byte-order mark, with tidy line ends', async () => {
    expect(await importText(file('﻿第一行\r\n\r\n\r\n\r\n第二行\r\n', 'a.txt'))).toEqual({ ok: true, text: '第一行\n\n第二行' });
    expect(await importText(file('# Heading\nbody', 'b.MD'))).toEqual({ ok: true, text: '# Heading\nbody' });
  });
  test('other types, empty files, broken files and files over 5 MB are refused with a reason', async () => {
    expect(await importText(file('x', 'scan.pdf'))).toEqual({ ok: false, error: 'type' });
    expect(await importText(file('x', 'noext'))).toEqual({ ok: false, error: 'type' });
    expect(await importText(file('   \n', 'blank.txt'))).toEqual({ ok: false, error: 'empty' });
    expect(await importText(file('not a zip at all', 'broken.docx'))).toEqual({ ok: false, error: 'read' });
    expect(await importText(file(zip({ 'other.xml': '<x/>' }), 'nodoc.docx'))).toEqual({ ok: false, error: 'read' });
    expect(await importText(file(new Uint8Array(MAX_IMPORT_BYTES + 1), 'big.txt'))).toEqual({ ok: false, error: 'size' });
  });
});

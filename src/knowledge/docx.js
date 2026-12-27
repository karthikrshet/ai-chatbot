'use strict';

const zlib = require('node:zlib');
const { decodeEntities } = require('./html');

const MAX_XML_BYTES = 20 * 1024 * 1024; // zip bomb guard

/** Read one entry of a zip archive held in memory. */
function readZipEntry(zip, name) {
  // The end-of-central-directory record sits in the last 64 KB.
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end === -1) throw new Error('not a valid .docx file');
  let offset = zip.readUInt32LE(end + 16);
  const count = zip.readUInt16LE(end + 10);
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(offset) !== 0x02014b50) throw new Error('damaged .docx file');
    const method = zip.readUInt16LE(offset + 10);
    const size = zip.readUInt32LE(offset + 20);
    const nameLength = zip.readUInt16LE(offset + 28);
    const local = zip.readUInt32LE(offset + 42);
    if (zip.toString('utf8', offset + 46, offset + 46 + nameLength) === name) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return zlib.inflateRawSync(data, { maxOutputLength: MAX_XML_BYTES });
      throw new Error('unsupported .docx compression');
    }
    offset += 46 + nameLength + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32);
  }
  throw new Error('not a Word document');
}

/** Extract headings, paragraphs, lists and table text from a .docx file. */
function docxToText(buffer) {
  const xml = readZipEntry(buffer, 'word/document.xml').toString('utf8');
  const blocks = [];
  for (const [, body] of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    // Text marked "hidden" in Word is invisible to readers: do not index it.
    const visible = body.replace(/<w:r(?:\s[^>]*)?>(?:(?!<\/w:r>)[\s\S])*?<w:vanish\s*\/>[\s\S]*?<\/w:r>/g, '');
    let text = '';
    for (const m of visible.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\b[^>]*\/>/g)) text += m[2] ? ' ' : m[1];
    text = decodeEntities(text).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const style = (body.match(/<w:pStyle w:val="([^"]+)"/) || [])[1] || '';
    const heading = style.match(/^(?:heading|berschrift|titre)\s?([1-6])$/i);
    if (/^title$/i.test(style)) blocks.push(`# ${text}`);
    else if (heading) blocks.push(`${'#'.repeat(Number(heading[1]))} ${text}`);
    else blocks.push(/<w:numPr>/.test(body) ? `- ${text}` : text);
  }
  return blocks.join('\n\n');
}

module.exports = { docxToText };

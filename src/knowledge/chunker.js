'use strict';

/**
 * Split a document into overlapping chunks, preferring heading and paragraph
 * boundaries. Each chunk keeps the nearest heading so answers can cite it.
 */
function chunkText(text, { chunkSize = 900, chunkOverlap = 150 } = {}) {
  if (chunkOverlap >= chunkSize) chunkOverlap = Math.floor(chunkSize / 4);
  const blocks = [];
  let heading = null;

  for (const para of String(text).split(/\n\s*\n/)) {
    const p = para.trim();
    if (!p) continue;
    const h = p.match(/^#{1,6}\s+(.+)$/m);
    if (h && p.split('\n').length === 1) {
      heading = h[1].trim();
      continue;
    }
    if (h && p.startsWith('#')) heading = h[1].trim();
    blocks.push({ heading, text: p });
  }

  const chunks = [];
  let current = { heading: null, parts: [], length: 0, fresh: false };

  const flush = () => {
    if (current.parts.length === 0) return;
    chunks.push({ heading: current.heading, text: current.parts.join('\n\n') });
    // Carry the tail of the previous chunk forward as overlap.
    const tail = current.parts.join('\n\n').slice(-chunkOverlap);
    const cut = tail.indexOf(' ');
    const overlap = chunkOverlap > 0 && cut !== -1 ? tail.slice(cut + 1) : '';
    current = { heading: current.heading, parts: overlap ? [overlap] : [], length: overlap.length, fresh: false };
  };

  for (const block of blocks) {
    if (block.heading !== current.heading && current.length > 0) {
      flush();
      current = { heading: block.heading, parts: [], length: 0, fresh: false };
    }
    current.heading = block.heading;

    if (block.text.length > chunkSize) {
      // Hard-split very long paragraphs on sentence boundaries.
      for (const piece of splitLong(block.text, chunkSize)) {
        if (current.length + piece.length > chunkSize) flush();
        current.parts.push(piece);
        current.length += piece.length;
        current.fresh = true;
      }
      continue;
    }

    if (current.length + block.text.length > chunkSize) flush();
    current.parts.push(block.text);
    current.length += block.text.length;
    current.fresh = true;
  }
  flush();

  // Drop chunks that are only overlap residue.
  return chunks.filter((c, i) => i === 0 || c.text.length > chunkOverlap + 20);
}

function splitLong(text, size) {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [text];
  const out = [];
  let buf = '';
  for (const s of sentences) {
    if (buf.length + s.length > size && buf) {
      out.push(buf.trim());
      buf = '';
    }
    if (s.length > size) {
      for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size).trim());
      continue;
    }
    buf += s;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

module.exports = { chunkText };

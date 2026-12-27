'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { htmlToText } = require('./html');
const { chunkText } = require('./chunker');
const { BM25Index } = require('./bm25');
const { docxToText } = require('./docx');
const { pdfToText } = require('./pdf');
const { embedChunks } = require('./embeddings');
const { Retriever } = require('./retriever');
const { detectInjection } = require('../security/injection');

const SUPPORTED = new Set(['.md', '.markdown', '.txt', '.html', '.htm', '.json']);
const BINARY = new Map([
  ['.pdf', pdfToText],
  ['.docx', docxToText],
]);
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_BINARY_BYTES = 25 * 1024 * 1024;

/** Parse simple `---\nkey: value\n---` front matter. */
function parseFrontMatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return { meta, body: raw.slice(m[0].length) };
}

function safeUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url, 'https://placeholder.invalid');
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    // Relative URLs are allowed and kept relative.
    return u.origin === 'https://placeholder.invalid' ? u.pathname + u.search + u.hash : u.href;
  } catch {
    return null;
  }
}

function isSupported(name) {
  const ext = path.extname(name).toLowerCase();
  return SUPPORTED.has(ext) || BINARY.has(ext);
}

/** Walk a directory without following symlinks out of it. */
function walk(dir, root = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) walk(full, root, out);
    else if (entry.isFile() && isSupported(entry.name)) {
      const rel = path.relative(root, full);
      if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
      out.push(full);
    }
  }
  return out;
}

/** Turn one file into zero or more documents ({ title, url, text, source }). */
function readDocuments(file, root, extracted = new Map()) {
  const stat = fs.statSync(file);
  const source = path.relative(root, file).split(path.sep).join('/');
  const extension = path.extname(file).toLowerCase();
  if (BINARY.has(extension)) {
    const result = extracted.get(file) || { error: 'not extracted' };
    if (result.error) return { docs: [], skipped: `${source}: ${result.error}` };
    if (!result.text.trim()) return { docs: [], skipped: `${source}: no text found (scanned documents need OCR first)` };
    const heading = (result.text.match(/^#\s+(.+)$/m) || [])[1];
    return { docs: [{ title: heading || path.basename(file, path.extname(file)).replace(/[-_]+/g, ' '), url: null, text: result.text, source }] };
  }
  if (stat.size > MAX_FILE_BYTES) return { docs: [], skipped: `${source}: larger than 2 MB` };
  const raw = fs.readFileSync(file, 'utf8');
  const ext = path.extname(file).toLowerCase();

  if (ext === '.json') {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return { docs: [], skipped: `${source}: invalid JSON` };
    }
    const items = Array.isArray(data) ? data : [data];
    const docs = items
      .filter((d) => d && typeof d.text === 'string')
      .map((d) => ({ title: String(d.title || source), url: safeUrl(d.url), text: d.text, source }));
    return { docs };
  }

  if (ext === '.html' || ext === '.htm') {
    const { title, text } = htmlToText(raw);
    return { docs: [{ title: title || source, url: null, text, source }] };
  }

  const { meta, body } = parseFrontMatter(raw);
  const firstHeading = (body.match(/^#\s+(.+)$/m) || [])[1];
  return {
    docs: [
      {
        title: meta.title || firstHeading || path.basename(file, ext),
        url: safeUrl(meta.url),
        text: body,
        source,
      },
    ],
  };
}

/**
 * Load every supported file in `dir` into a fresh BM25 index.
 * Returns the index plus a report (counts, skipped files, warnings).
 */
function buildKnowledgeBase({ dir, chunkSize, chunkOverlap, extracted }, logger) {
  const index = new BM25Index();
  const report = { files: 0, chunks: 0, skipped: [], warnings: [], sources: [] };
  if (!fs.existsSync(dir)) {
    report.warnings.push(`Content directory not found: ${dir}`);
    return { index, report };
  }

  for (const file of walk(dir)) {
    const { docs, skipped } = readDocuments(file, dir, extracted);
    if (skipped) {
      report.skipped.push(skipped);
      continue;
    }
    report.files += 1;
    const chunksBefore = report.chunks;
    for (const doc of docs) {
      const scan = detectInjection(doc.text);
      if (scan.score >= 0.7) {
        report.warnings.push(
          `${doc.source}: content looks like it contains instructions aimed at the AI (${scan.matches.join(', ')}). ` +
            'It is still indexed as plain data, but please review it.'
        );
      }
      chunkText(doc.text, { chunkSize, chunkOverlap }).forEach((chunk, i) => {
        index.add({
          id: `${doc.source}#${i}`,
          title: doc.title,
          heading: chunk.heading,
          source: doc.source,
          url: doc.url,
          text: chunk.text,
        });
        report.chunks += 1;
      });
    }
    report.sources.push({ source: path.relative(dir, file).split(path.sep).join('/'), title: docs[0]?.title || null, chunks: report.chunks - chunksBefore });
  }

  for (const w of report.warnings) logger && logger.warn('content warning', { warning: w });
  return { index, report };
}

/** Extract text from PDF and Word files, which cannot be read as plain text. */
async function extractBinaryFiles(dir) {
  const extracted = new Map();
  if (!fs.existsSync(dir)) return extracted;
  for (const file of walk(dir)) {
    const extract = BINARY.get(path.extname(file).toLowerCase());
    if (!extract) continue;
    try {
      if (fs.statSync(file).size > MAX_BINARY_BYTES) throw new Error('larger than 25 MB');
      extracted.set(file, { text: await extract(fs.readFileSync(file)) });
    } catch (err) {
      extracted.set(file, { error: err.message });
    }
  }
  return extracted;
}

/**
 * Load everything the bot can answer from: text files, PDF and Word files,
 * plus embeddings when semantic search is on. If the embedding service is
 * down, keyword search still works.
 */
async function loadKnowledge(content, { embedder = null, store = null, logger } = {}) {
  const { index, report } = buildKnowledgeBase({ ...content, extracted: await extractBinaryFiles(content.dir) }, logger);
  let vectors = null;
  if (embedder && index.size) {
    try {
      const result = await embedChunks(index.docs, embedder, store);
      vectors = result.vectors;
      logger?.info('embeddings ready', { chunks: index.size, computed: result.embedded });
    } catch (err) {
      logger?.error('embeddings failed, using keyword search only', { error: err.message, detail: err.detail });
      report.warnings.push('Semantic search is off: the embedding service could not be reached.');
    }
  }
  return { retriever: new Retriever({ index, vectors, embedder, minSimilarity: content.minSimilarity, logger }), index, report };
}

module.exports = { loadKnowledge, extractBinaryFiles, buildKnowledgeBase, parseFrontMatter, readDocuments, walk, safeUrl };

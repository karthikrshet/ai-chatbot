'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { htmlToText } = require('./html');
const { chunkText } = require('./chunker');
const { BM25Index } = require('./bm25');
const { detectInjection } = require('../security/injection');

const SUPPORTED = new Set(['.md', '.markdown', '.txt', '.html', '.htm', '.json']);
const MAX_FILE_BYTES = 2 * 1024 * 1024;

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

/** Walk a directory without following symlinks out of it. */
function walk(dir, root = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) walk(full, root, out);
    else if (entry.isFile() && SUPPORTED.has(path.extname(entry.name).toLowerCase())) {
      const rel = path.relative(root, full);
      if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
      out.push(full);
    }
  }
  return out;
}

/** Turn one file into zero or more documents ({ title, url, text, source }). */
function readDocuments(file, root) {
  const stat = fs.statSync(file);
  const source = path.relative(root, file).split(path.sep).join('/');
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
function buildKnowledgeBase({ dir, chunkSize, chunkOverlap }, logger) {
  const index = new BM25Index();
  const report = { files: 0, chunks: 0, skipped: [], warnings: [] };
  if (!fs.existsSync(dir)) {
    report.warnings.push(`Content directory not found: ${dir}`);
    return { index, report };
  }

  for (const file of walk(dir)) {
    const { docs, skipped } = readDocuments(file, dir);
    if (skipped) {
      report.skipped.push(skipped);
      continue;
    }
    report.files += 1;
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
  }

  for (const w of report.warnings) logger && logger.warn('content warning', { warning: w });
  return { index, report };
}

module.exports = { buildKnowledgeBase, parseFrontMatter, readDocuments, walk, safeUrl };

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { InputError } = require('./security/sanitize');

/**
 * Content written from the dashboard lives in its own folder, so the
 * dashboard can never touch files the owner manages by hand.
 */
const MANAGED = '_managed';
const FILE_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}-]{0,90}\.md$/u;
const MAX_CHARS = 100_000;

function fileNameFor(title) {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^[-\p{M}]+|-+$/gu, '')
    .slice(0, 60);
  const hash = crypto.createHash('sha256').update(title.toLowerCase()).digest('hex').slice(0, 8);
  return `${slug || 'page'}-${hash}.md`;
}

function saveManaged(contentDir, { title, text, url }) {
  const cleanTitle = String(title ?? '').replace(/\s+/g, ' ').trim();
  const cleanText = String(text ?? '').trim();
  if (!cleanTitle || cleanTitle.length > 300) throw new InputError('Add a title of up to 300 characters.', 'invalid_title');
  if (!cleanText || cleanText.length > MAX_CHARS) throw new InputError('Add some text, up to 100,000 characters.', 'invalid_text');
  if (url && !/^(https?:\/\/|\/)\S+$/i.test(url)) throw new InputError('The link must start with https:// or /.', 'invalid_url');
  const dir = path.join(contentDir, MANAGED);
  fs.mkdirSync(dir, { recursive: true });
  const name = fileNameFor(cleanTitle);
  const body = `---\ntitle: "${cleanTitle.replace(/"/g, "'")}"\n${url ? `url: ${url}\n` : ''}---\n\n# ${cleanTitle}\n\n${cleanText}\n`;
  // Write then rename: a reload in between never sees half a file.
  const target = path.join(dir, name);
  fs.writeFileSync(`${target}.tmp`, body);
  fs.renameSync(`${target}.tmp`, target);
  return `${MANAGED}/${name}`;
}

function managedPath(contentDir, source) {
  const [folder, name, ...rest] = String(source).split('/');
  if (folder !== MANAGED || rest.length || !FILE_NAME.test(name || '')) return null;
  return path.join(contentDir, MANAGED, name);
}

function readManaged(contentDir, source) {
  const file = managedPath(contentDir, source);
  return file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function deleteManaged(contentDir, source) {
  const file = managedPath(contentDir, source);
  if (!file || !fs.existsSync(file)) return false;
  fs.unlinkSync(file);
  return true;
}

module.exports = { saveManaged, readManaged, deleteManaged, MANAGED };

'use strict';

const MAX_PAGES = 500;

/** Extract text from a PDF. Scanned PDFs hold images only and return ''. */
async function pdfToText(buffer) {
  let unpdf;
  try {
    unpdf = await import('unpdf');
  } catch {
    throw new Error('PDF support is not installed (run: npm install unpdf)');
  }
  const pdf = await unpdf.getDocumentProxy(new Uint8Array(buffer), { isEvalSupported: false });
  try {
    if (pdf.numPages > MAX_PAGES) throw new Error(`more than ${MAX_PAGES} pages`);
    const { text } = await unpdf.extractText(pdf, { mergePages: false });
    return text.map((page) => page.trim()).filter(Boolean).join('\n\n');
  } finally {
    await pdf.destroy?.();
  }
}

module.exports = { pdfToText };

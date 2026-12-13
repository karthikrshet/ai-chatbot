'use strict';

// Zero-width, bidi override and other invisible formatting characters that are
// used to smuggle hidden instructions ("ASCII smuggling", Trojan Source).
const INVISIBLE = /[­͏؜ᅟᅠ឴឵᠋-᠏​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ\u{E0000}-\u{E007F}]/gu;
// C0/C1 control characters except tab and newline.
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

class InputError extends Error {
  constructor(message, code = 'invalid_input') {
    super(message);
    this.code = code;
    this.status = 400;
  }
}

/**
 * Normalize untrusted user text before it gets anywhere near the model.
 */
function sanitizeInput(value, { maxChars = 1000 } = {}) {
  if (typeof value !== 'string') throw new InputError('Message must be a string.');
  let text = value.normalize('NFKC');
  text = text.replace(INVISIBLE, '').replace(CONTROL, '');
  text = text.replace(/\r\n?/g, '\n').replace(/[ \t]{3,}/g, '  ').replace(/\n{4,}/g, '\n\n\n');
  text = text.trim();
  if (!text) throw new InputError('Message is empty.', 'empty_message');
  if ([...text].length > maxChars) {
    throw new InputError(`Message is too long (max ${maxChars} characters).`, 'message_too_long');
  }
  return text;
}

/** True when the string contains characters we would strip. */
function hasHiddenCharacters(value) {
  INVISIBLE.lastIndex = 0;
  return INVISIBLE.test(String(value));
}

module.exports = { sanitizeInput, hasHiddenCharacters, InputError };

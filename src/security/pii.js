'use strict';

/** Luhn checksum, so order numbers are not mistaken for card numbers. */
function isCardNumber(digits) {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/**
 * Mask emails, card numbers and phone numbers. Applied to every question and
 * answer before it is stored. Pattern-based: it does not catch names or
 * street addresses.
 */
function redactPII(text) {
  return String(text)
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, '[email]')
    .replace(/(?<![\p{L}\p{N}])\+?\(?\d(?:[ ().-]{0,2}\d){8,18}(?![\p{L}\p{N}])/gu, (match) =>
      isCardNumber(match.replace(/\D/g, '')) ? '[card]' : '[phone]'
    );
}

module.exports = { redactPII, isCardNumber };

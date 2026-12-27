'use strict';

/**
 * Daily cap on paid model calls across all visitors. Per-IP rate limits do
 * not stop an attack from many addresses; this puts a ceiling on the bill.
 */
function createBudget({ limit = 0, used = 0, now = Date.now } = {}) {
  const today = () => new Date(now()).toISOString().slice(0, 10);
  let day = today();
  let count = used;
  return {
    take() {
      if (today() !== day) {
        day = today();
        count = 0;
      }
      if (limit > 0 && count >= limit) return false;
      count += 1;
      return true;
    },
    get used() {
      return today() === day ? count : 0;
    },
    limit,
  };
}

module.exports = { createBudget };

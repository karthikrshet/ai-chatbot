'use strict';

/** Small LRU cache with expiry for answers to repeated questions. */
function createCache({ max = 500, ttlMs = 3_600_000, now = Date.now } = {}) {
  const entries = new Map();
  return {
    get(key) {
      const hit = entries.get(key);
      if (!hit) return undefined;
      entries.delete(key);
      if (hit.expires <= now()) return undefined;
      entries.set(key, hit); // most recently used goes last
      return hit.value;
    },
    set(key, value) {
      if (max <= 0) return;
      entries.delete(key);
      entries.set(key, { value, expires: now() + ttlMs });
      if (entries.size > max) entries.delete(entries.keys().next().value);
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
}

module.exports = { createCache };

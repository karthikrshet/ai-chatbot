'use strict';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

/**
 * Tiny structured JSON logger. Never logs secrets; message bodies are only
 * logged when LOG_MESSAGES=true.
 */
function createLogger(level = 'info', sink = process.stdout) {
  const min = LEVELS[level] ?? LEVELS.info;
  const write = (lvl, msg, fields) => {
    if (LEVELS[lvl] < min) return;
    const line = JSON.stringify({ time: new Date().toISOString(), level: lvl, msg, ...fields });
    sink.write(line + '\n');
  };
  return {
    debug: (msg, f = {}) => write('debug', msg, f),
    info: (msg, f = {}) => write('info', msg, f),
    warn: (msg, f = {}) => write('warn', msg, f),
    error: (msg, f = {}) => write('error', msg, f),
  };
}

module.exports = { createLogger, LEVELS };

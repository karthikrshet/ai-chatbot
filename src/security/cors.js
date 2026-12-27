'use strict';

/**
 * Strict CORS + origin allow-list.
 *
 * Browsers always send `Origin` on cross-site POSTs, so rejecting unknown
 * origins stops other websites from embedding your bot and spending your
 * LLM credits. Requests without an Origin (curl, server-to-server) are still
 * subject to rate limiting.
 */
function originAllowed(origin, allowed) {
  if (!origin) return true;
  if (allowed.length === 0) return true; // development: allow all
  return allowed.some((a) => {
    if (a === '*') return true;
    if (a.startsWith('*.')) {
      try {
        const { hostname, protocol } = new URL(origin);
        return protocol === 'https:' && (hostname === a.slice(2) || hostname.endsWith(a.slice(1)));
      } catch {
        return false;
      }
    }
    return a.replace(/\/$/, '') === origin;
  });
}

/** The server's own pages (demo, dashboard) may always use its API. */
function sameHost(origin, host) {
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

function corsMiddleware(allowed) {
  return (req, res, next) => {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    if (!originAllowed(origin, allowed) && !sameHost(origin, req.headers.host)) {
      return res.status(403).json({ error: { code: 'origin_not_allowed', message: 'This origin is not allowed.' } });
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  };
}

module.exports = { corsMiddleware, originAllowed };

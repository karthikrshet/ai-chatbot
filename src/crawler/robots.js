'use strict';

/**
 * Minimal robots.txt parser: honours Allow/Disallow for our user agent or
 * "*", with longest-match precedence, "*" wildcards and "$" anchors.
 */
function parseRobots(text, userAgent = 'AIChatbot-Crawler') {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  const sitemaps = [];

  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i === -1) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();

    if (key === 'user-agent') {
      if (!lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === 'sitemap') sitemaps.push(value);
    else if (current && (key === 'allow' || key === 'disallow')) current.rules.push({ allow: key === 'allow', path: value });
  }

  const ua = userAgent.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== '*' && ua.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
  const rules = chosen.flatMap((g) => g.rules).filter((r) => r.path !== '' || r.allow);

  function toRegex(p) {
    const anchored = p.endsWith('$');
    const body = (anchored ? p.slice(0, -1) : p).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp('^' + body + (anchored ? '$' : ''));
  }

  return {
    sitemaps,
    isAllowed(pathname) {
      let best = null;
      for (const r of rules) {
        if (!r.path) continue;
        if (toRegex(r.path).test(pathname)) {
          if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
        }
      }
      return best ? best.allow : true;
    },
  };
}

module.exports = { parseRobots };

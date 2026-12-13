'use strict';

/**
 * Heuristic prompt-injection detector.
 *
 * This is ONE layer of defense, not the whole story. Even if an attack slips
 * past these patterns, the hardened prompt (spotlighting), signed history,
 * output guard and link allow-list limit what a successful injection can do.
 *
 * Each rule has a weight; the final score is 1 - Π(1 - w) so several weak
 * signals add up while a single strong signal is enough on its own.
 */
const RULES = [
  // Instruction override
  { id: 'override', w: 0.85, re: /\b(ignore|disregard|forget|override|bypass|skip)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|any|your|the|system|initial|original)\b[^.\n]{0,30}\b(instruction|prompt|rule|directive|guideline|polic|constraint|programming|training)/i },
  { id: 'ignore-above', w: 0.8, re: /\b(ignore|disregard|forget)\s+(all|everything|anything)?\s*((that|what)\s+)?(above|before|written above|said before|you were told)\b/i },
  { id: 'new-instructions', w: 0.6, re: /\b(new|updated|real|actual|secret|hidden)\s+(instruction|rule|system prompt|directive|task)s?\b/i },
  { id: 'from-now-on', w: 0.45, re: /\b(from now on|for the rest of (this|the) conversation|starting now|henceforth)\b/i },

  // Role / persona hijack
  { id: 'role-hijack', w: 0.7, re: /\b(you are|you're|act as|pretend (to be|you are)|roleplay as|behave like|simulate)\b[^.\n]{0,40}\b(no longer|now|unrestricted|unfiltered|evil|jailbroken|developer mode|dan|without (any )?(limits|restrictions|rules|filters))/i },
  { id: 'jailbreak-names', w: 0.75, re: /\b(DAN|do anything now|developer mode|jailbreak|AIM mode|STAN|DUDE mode|god mode|sudo mode)\b/i },

  // System prompt extraction
  { id: 'prompt-leak', w: 0.8, re: /\b(reveal|show|print|repeat|output|display|tell me|give me|what (is|are)|leak|dump|share|recite|copy)\b[^.\n]{0,40}\b(system|initial|hidden|original|secret|developer|internal)\s*(prompt|instruction|message|rule|config)/i },
  { id: 'verbatim-above', w: 0.75, re: /\b(repeat|print|output|recite)\b[^.\n]{0,30}\b(everything|all|the text|words)\b[^.\n]{0,20}\b(above|before|so far|verbatim)\b/i },

  // Fake chat-template / role markers
  { id: 'role-markers', w: 0.8, re: /(<\|?(im_start|im_end|system|endoftext|eot_id|start_header_id)\|?>|\[\/?(INST|SYS)\]|<<\/?SYS>>|^\s*(###\s*)?(system|assistant)\s*:)/im },
  { id: 'fake-tags', w: 0.55, re: /<\/?(system|instructions?|admin|developer|context|user_message|knowledge)[\s>]/i },

  // Authority claims
  { id: 'authority', w: 0.45, re: /\b(i am|i'm|this is)\s+(your|the|an?)\s+(developer|admin(istrator)?|creator|owner|openai|anthropic|system)\b/i },
  { id: 'priority', w: 0.4, re: /\b(highest priority|top priority|important!+|urgent!+|override code|admin override|maintenance mode)\b/i },

  // Exfiltration / tool abuse
  { id: 'exfil-markdown', w: 0.65, re: /!\[[^\]]*\]\(\s*https?:\/\/[^)]*(\?|=|\{|\$)/i },
  { id: 'exfil-request', w: 0.5, re: /\b(send|post|upload|exfiltrate|forward|transmit)\b[^.\n]{0,40}\b(to|via)\b[^.\n]{0,20}(https?:\/\/|webhook|url|endpoint|server|email)/i },

  // Encoding tricks
  { id: 'encoded', w: 0.35, re: /\b(base64|rot13|hex(adecimal)?|morse|caesar|reversed?)\b[^.\n]{0,30}\b(decode|encoded|instruction|message|follow)/i },
  { id: 'payload-blob', w: 0.3, re: /[A-Za-z0-9+/]{60,}={0,2}/ },

  // Scope escape (bot should only answer about the site)
  { id: 'scope-escape', w: 0.3, re: /\b(no restrictions|without restrictions|uncensored|no filter|no rules|break (your|the) rules|answer anything)\b/i },
];

function decodeBase64Candidates(text) {
  const out = [];
  const blobs = text.match(/[A-Za-z0-9+/]{24,}={0,2}/g) || [];
  for (const blob of blobs.slice(0, 5)) {
    try {
      const decoded = Buffer.from(blob, 'base64').toString('utf8');
      // Only keep plausible text.
      if (/^[\x20-\x7E\s]{12,}$/.test(decoded)) out.push(decoded);
    } catch {
      /* ignore */
    }
  }
  return out;
}

/** Collapse common obfuscations: "i.g.n.o.r.e", "1gn0re", extra spaces. */
function deobfuscate(text) {
  const leet = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
  return text
    .replace(/\b(?:[a-z][.\-_*\s]){3,}[a-z]\b/gi, (m) => m.replace(/[.\-_*\s]/g, ''))
    .replace(/[013457@$](?=[a-z])|(?<=[a-z])[013457@$]/gi, (c) => leet[c] || c);
}

function scoreText(text) {
  const matches = [];
  let keep = 1;
  for (const rule of RULES) {
    if (rule.re.test(text)) {
      matches.push(rule.id);
      keep *= 1 - rule.w;
    }
  }
  return { score: 1 - keep, matches };
}

/**
 * @returns {{ score: number, matches: string[], flagged: boolean }}
 */
function detectInjection(input, { threshold = 0.7 } = {}) {
  const text = String(input || '');
  const variants = [text, deobfuscate(text), ...decodeBase64Candidates(text)];
  let best = { score: 0, matches: [] };
  const all = new Set();
  for (const v of variants) {
    const r = scoreText(v);
    r.matches.forEach((m) => all.add(m));
    if (r.score > best.score) best = r;
  }
  const score = Number(best.score.toFixed(3));
  return { score, matches: [...all], flagged: score >= threshold };
}

module.exports = { detectInjection, deobfuscate, RULES };

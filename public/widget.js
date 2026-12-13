/*!
 * AI Chatbot widget — https://github.com/karthikrshet/ai-chatbot
 * MIT License. Icons: Lucide (ISC). Drop-in: <script src="https://your-server/widget.js" defer></script>
 *
 * Security notes:
 *  - Rendered inside a closed Shadow DOM so the host page's CSS/JS can't
 *    accidentally restyle or read it, and it can't break the host page.
 *  - Bot replies are NEVER inserted with innerHTML. A tiny markdown renderer
 *    builds DOM nodes with textContent; links are limited to http(s) and open
 *    with rel="noopener noreferrer nofollow".
 */
(function () {
  'use strict';
  if (window.__aiChatbotLoaded) return;
  window.__aiChatbotLoaded = true;

  var script = document.currentScript || document.querySelector('script[src*="widget.js"]');
  var ds = (script && script.dataset) || {};
  var server = (ds.server || (script ? new URL(script.src, location.href).origin : location.origin)).replace(/\/$/, '');

  var opts = {
    title: ds.title || 'Ask us anything',
    subtitle: ds.subtitle || 'Answers from our website',
    greeting: ds.greeting || 'Hi! 👋 How can I help you today?',
    placeholder: ds.placeholder || 'Type your question…',
    color: /^#[0-9a-f]{3,8}$/i.test(ds.color || '') ? ds.color : '#4f46e5',
    position: ds.position === 'left' ? 'left' : 'right',
    theme: ds.theme === 'dark' ? 'dark' : 'light',
    suggestions: (ds.suggestions || '').split('|').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 4),
    open: ds.open === 'true',
    maxChars: parseInt(ds.maxChars || '1000', 10) || 1000,
  };

  var STORAGE_KEY = 'ai-chatbot:' + server;
  var state = { history: [], busy: false, open: false };
  try {
    var saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(saved)) state.history = saved.slice(-20);
  } catch (e) { /* storage may be blocked */ }

  function persist() {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state.history.slice(-20))); } catch (e) { /* ignore */ }
  }

  // ---------- DOM helpers ----------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        if (k === 'text') node.textContent = attrs[k];
        else if (k === 'class') node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      }
    }
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function safeHref(url) {
    try {
      var u = new URL(url, server);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    } catch (e) { return null; }
  }

  /** Inline markdown: **bold**, `code`, [label](url). Built with DOM nodes only. */
  function renderInline(text, parent) {
    var re = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;
    var last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[2]) parent.appendChild(el('strong', { text: m[2] }));
      else if (m[3]) parent.appendChild(el('code', { text: m[3] }));
      else if (m[4]) {
        var href = safeHref(m[5]);
        parent.appendChild(href ? el('a', { href: href, target: '_blank', rel: 'noopener noreferrer nofollow', text: m[4] }) : document.createTextNode(m[4]));
      }
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function renderMarkdown(text, container) {
    container.textContent = '';
    var lines = String(text).split('\n');
    var list = null;
    lines.forEach(function (line) {
      var item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (item) {
        if (!list) { list = el('ul'); container.appendChild(list); }
        var li = el('li'); renderInline(item[1], li); list.appendChild(li);
        return;
      }
      list = null;
      if (!line.trim()) return;
      var p = el('p'); renderInline(line.replace(/^#+\s*/, ''), p); container.appendChild(p);
    });
  }

  // ---------- Icons (Lucide, ISC License — https://lucide.dev) ----------
  // Embedded as data so the widget needs no runtime dependency on the host
  // page. These are the same icons as lucide-react's <MessageCircle />, <X />…
  var ICONS = {
    'message-circle': [['path', { d: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z' }]],
    x: [['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]],
    'send-horizontal': [['path', { d: 'm3 3 3 9-3 9 19-9Z' }], ['path', { d: 'M6 12h16' }]],
    'rotate-ccw': [['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }], ['path', { d: 'M3 3v5h5' }]],
    'file-text': [
      ['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }],
      ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }], ['path', { d: 'M16 13H8' }], ['path', { d: 'M16 17H8' }], ['path', { d: 'M10 9H8' }],
    ],
    bot: [
      ['path', { d: 'M12 8V4H8' }], ['rect', { width: '16', height: '12', x: '4', y: '8', rx: '2' }],
      ['path', { d: 'M2 14h2' }], ['path', { d: 'M20 14h2' }], ['path', { d: 'M15 13v2' }], ['path', { d: 'M9 13v2' }],
    ],
    'shield-check': [
      ['path', { d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }],
      ['path', { d: 'm9 12 2 2 4-4' }],
    ],
    'circle-alert': [
      ['circle', { cx: '12', cy: '12', r: '10' }], ['line', { x1: '12', x2: '12', y1: '8', y2: '12' }],
      ['line', { x1: '12', x2: '12.01', y1: '16', y2: '16' }],
    ],
  };
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function icon(name, size) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    var attrs = { xmlns: SVG_NS, width: size || 20, height: size || 20, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      'aria-hidden': 'true', class: 'lucide lucide-' + name };
    for (var a in attrs) svg.setAttribute(a, String(attrs[a]));
    (ICONS[name] || []).forEach(function (node) {
      var child = document.createElementNS(SVG_NS, node[0]);
      for (var k in node[1]) child.setAttribute(k, node[1][k]);
      svg.appendChild(child);
    });
    return svg;
  }

  function setIcon(button, name, size) {
    button.textContent = '';
    button.appendChild(icon(name, size));
  }

  // ---------- Styles ----------
  var css = [
    ':host{all:initial}',
    '*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}',
    '.wrap{--c:' + opts.color + ';--bg:#fff;--fg:#111827;--muted:#6b7280;--bubble:#f3f4f6;--border:#e5e7eb;position:fixed;bottom:20px;' + opts.position + ':20px;z-index:2147483000}',
    '.wrap.dark{--bg:#111827;--fg:#f9fafb;--muted:#9ca3af;--bubble:#1f2937;--border:#374151}',
    '.launcher{width:60px;height:60px;border-radius:50%;border:0;background:var(--c);color:#fff;cursor:pointer;box-shadow:0 10px 25px rgba(0,0,0,.2);display:flex;align-items:center;justify-content:center;transition:transform .2s}',
    '.launcher:hover{transform:scale(1.06)}.launcher:focus-visible{outline:3px solid #fff;outline-offset:2px}',
    '.launcher svg{transition:transform .2s}.launcher:hover svg{transform:rotate(-8deg)}',
    '.icon-btn{display:flex;align-items:center;justify-content:center}',
    '.badge{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:999px;padding:3px 9px;margin-top:8px}',
    '.dark .badge{background:#064e3b;color:#a7f3d0;border-color:#065f46}',
    '.src{display:inline-flex;align-items:center;gap:5px}.src svg{flex-shrink:0;opacity:.75}.src span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
    '.err{display:flex;gap:8px;align-items:flex-start}.err svg{flex-shrink:0;margin-top:2px}',
    '.panel{position:absolute;bottom:76px;' + opts.position + ':0;width:380px;max-width:calc(100vw - 32px);height:600px;max-height:calc(100vh - 110px);background:var(--bg);color:var(--fg);border-radius:18px;box-shadow:0 20px 50px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden;border:1px solid var(--border)}',
    '.panel.open{display:flex;animation:pop .18s ease-out}',
    '@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}',
    '.head{background:var(--c);color:#fff;padding:16px 18px;display:flex;align-items:center;gap:12px}',
    '.avatar{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-weight:700}',
    '.titles{flex:1;min-width:0}.title{font-weight:650;font-size:15px}.subtitle{font-size:12px;opacity:.85;margin-top:2px}',
    '.icon-btn{background:transparent;border:0;color:#fff;cursor:pointer;padding:6px;border-radius:8px;opacity:.9;font-size:13px}',
    '.icon-btn:hover{background:rgba(255,255,255,.15)}',
    '.msgs{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}',
    '.msg{max-width:85%;padding:10px 14px;border-radius:16px;font-size:14px;line-height:1.5;word-wrap:break-word;overflow-wrap:anywhere}',
    '.msg p{margin:0 0 6px}.msg p:last-child{margin:0}.msg ul{margin:4px 0;padding-left:18px}.msg code{background:rgba(0,0,0,.07);padding:1px 4px;border-radius:4px;font-family:ui-monospace,monospace;font-size:12.5px}',
    '.msg a{color:var(--c);font-weight:550}',
    '.bot{background:var(--bubble);align-self:flex-start;border-bottom-left-radius:4px}',
    '.user{background:var(--c);color:#fff;align-self:flex-end;border-bottom-right-radius:4px;white-space:pre-wrap}',
    '.err{background:#fef2f2;color:#991b1b;align-self:flex-start;font-size:13px}',
    '.sources{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
    '.src{font-size:11.5px;border:1px solid var(--border);background:var(--bg);color:var(--fg);border-radius:999px;padding:3px 10px;text-decoration:none;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    'a.src:hover{border-color:var(--c)}',
    '.typing{display:inline-flex;gap:4px}.typing span{width:7px;height:7px;border-radius:50%;background:var(--muted);animation:b 1.2s infinite}',
    '.typing span:nth-child(2){animation-delay:.15s}.typing span:nth-child(3){animation-delay:.3s}',
    '@keyframes b{0%,60%,100%{opacity:.3;transform:none}30%{opacity:1;transform:translateY(-3px)}}',
    '.chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 8px}',
    '.chip{border:1px solid var(--c);color:var(--c);background:transparent;border-radius:999px;padding:6px 12px;font-size:12.5px;cursor:pointer}',
    '.chip:hover{background:var(--c);color:#fff}',
    'form{display:flex;gap:8px;padding:12px;border-top:1px solid var(--border);align-items:flex-end}',
    'textarea{flex:1;resize:none;border:1px solid var(--border);background:var(--bg);color:var(--fg);border-radius:12px;padding:10px 12px;font-size:14px;max-height:120px;min-height:42px;line-height:1.4;outline:none}',
    'textarea:focus{border-color:var(--c);box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 20%,transparent)}',
    '.send{width:42px;height:42px;border-radius:12px;border:0;background:var(--c);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0}',
    '.send:disabled{opacity:.45;cursor:not-allowed}',
    '.foot{text-align:center;font-size:11px;color:var(--muted);padding:0 0 8px}',
    '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}',
    '@media (max-width:480px){.panel{position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;border-radius:0}.wrap{bottom:16px;' + opts.position + ':16px}}',
    '@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}',
  ].join('\n');

  // ---------- Build UI ----------
  var host = el('div', { id: 'ai-chatbot-widget' });
  var root = host.attachShadow({ mode: 'closed' });
  var style = el('style'); style.textContent = css; root.appendChild(style);

  var wrap = el('div', { class: 'wrap' + (opts.theme === 'dark' ? ' dark' : '') });
  var launcher = el('button', { class: 'launcher', type: 'button', 'aria-label': 'Open chat', 'aria-expanded': 'false' });
  setIcon(launcher, 'message-circle', 28);

  var panel = el('div', { class: 'panel', role: 'dialog', 'aria-label': opts.title, 'aria-modal': 'false' });
  var clearBtn = el('button', { class: 'icon-btn', type: 'button', title: 'Start a new chat', 'aria-label': 'Start a new chat' });
  setIcon(clearBtn, 'rotate-ccw', 18);
  var closeBtn = el('button', { class: 'icon-btn', type: 'button', title: 'Close', 'aria-label': 'Close chat' });
  setIcon(closeBtn, 'x', 20);

  var head = el('div', { class: 'head' }, [
    el('div', { class: 'avatar', 'aria-hidden': 'true' }, [icon('bot', 22)]),
    el('div', { class: 'titles' }, [el('div', { class: 'title', text: opts.title }), el('div', { class: 'subtitle', text: opts.subtitle })]),
    clearBtn,
    closeBtn,
  ]);

  var msgs = el('div', { class: 'msgs', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions' });
  var chips = el('div', { class: 'chips' });
  var input = el('textarea', { rows: '1', placeholder: opts.placeholder, 'aria-label': 'Your message', maxlength: String(opts.maxChars) });
  var send = el('button', { class: 'send', type: 'submit', 'aria-label': 'Send message' });
  setIcon(send, 'send-horizontal', 18);
  var form = el('form', { novalidate: '' }, [input, send]);
  var foot = el('div', { class: 'foot', text: 'AI answers can be imperfect. Check important details.' });

  panel.appendChild(head); panel.appendChild(msgs); panel.appendChild(chips); panel.appendChild(form); panel.appendChild(foot);
  wrap.appendChild(panel); wrap.appendChild(launcher);
  root.appendChild(wrap);

  // ---------- Rendering ----------
  function scrollDown() { msgs.scrollTop = msgs.scrollHeight; }

  function addBubble(role, text, sources, blocked) {
    var bubble = el('div', { class: 'msg ' + (role === 'user' ? 'user' : role === 'error' ? 'err' : 'bot') });
    if (role === 'assistant') renderMarkdown(text, bubble);
    else if (role === 'error') { bubble.appendChild(icon('circle-alert', 16)); bubble.appendChild(el('span', { text: text })); }
    else bubble.textContent = text;
    if (sources && sources.length) bubble.appendChild(renderSources(sources));
    if (blocked) {
      var badge = el('div', { class: 'badge', title: 'This message looked like an attempt to manipulate the assistant, so it was not processed.' });
      badge.appendChild(icon('shield-check', 13));
      badge.appendChild(el('span', { text: 'Protected' }));
      bubble.appendChild(badge);
    }
    msgs.appendChild(bubble);
    scrollDown();
    return bubble;
  }

  function renderSources(sources) {
    var box = el('div', { class: 'sources', 'aria-label': 'Sources' });
    sources.forEach(function (s) {
      var label = s.heading ? s.title + ' › ' + s.heading : s.title;
      var href = s.url && safeHref(s.url);
      var chip = href
        ? el('a', { class: 'src', href: href, target: '_blank', rel: 'noopener noreferrer', title: label })
        : el('span', { class: 'src', title: label });
      chip.appendChild(icon('file-text', 13));
      chip.appendChild(el('span', { text: label }));
      box.appendChild(chip);
    });
    return box;
  }

  function renderChips() {
    chips.textContent = '';
    if (state.history.length || !opts.suggestions.length) return;
    opts.suggestions.forEach(function (s) {
      var c = el('button', { class: 'chip', type: 'button', text: s });
      c.addEventListener('click', function () { ask(s); });
      chips.appendChild(c);
    });
  }

  function renderAll() {
    msgs.textContent = '';
    addBubble('assistant', opts.greeting);
    state.history.forEach(function (h) { addBubble(h.role, h.content, h.sources, h.blocked); });
    renderChips();
  }

  function typingBubble() {
    var b = el('div', { class: 'msg bot' }, [el('span', { class: 'typing', 'aria-label': 'Assistant is typing' }, [el('span'), el('span'), el('span')])]);
    msgs.appendChild(b); scrollDown();
    return b;
  }

  // ---------- Networking ----------
  function payloadHistory() {
    return state.history.map(function (h) {
      return h.role === 'assistant' ? { role: 'assistant', content: h.content, sig: h.sig } : { role: 'user', content: h.content };
    });
  }

  async function ask(text) {
    text = String(text || '').trim();
    if (!text || state.busy) return;
    if (text.length > opts.maxChars) text = text.slice(0, opts.maxChars);
    state.busy = true; send.disabled = true;
    chips.textContent = '';
    addBubble('user', text);
    var history = payloadHistory();
    state.history.push({ role: 'user', content: text });
    persist();

    var bubble = typingBubble();
    var streamed = '';

    try {
      var res = await fetch(server + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ message: text, history: history, stream: true }),
        credentials: 'omit',
      });
      if (!res.ok) {
        var errBody = await res.json().catch(function () { return {}; });
        throw new Error((errBody.error && errBody.error.message) || 'Something went wrong. Please try again.');
      }
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      var result = null;
      for (;;) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        var idx;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          var raw = buffer.slice(0, idx); buffer = buffer.slice(idx + 2);
          var ev = (raw.match(/^event: (.*)$/m) || [])[1];
          var data = (raw.match(/^data: (.*)$/m) || [])[1];
          if (!data) continue;
          var json = JSON.parse(data);
          if (ev === 'token') {
            streamed += json.t;
            bubble.textContent = streamed; // plain text while streaming
            scrollDown();
          } else if (ev === 'done') {
            result = json;
          } else if (ev === 'error') {
            throw new Error(json.message || 'Something went wrong.');
          }
        }
      }
      if (!result) throw new Error('Connection interrupted. Please try again.');
      bubble.remove();
      addBubble('assistant', result.reply, result.sources, result.blocked);
      state.history.push({ role: 'assistant', content: result.reply, sig: result.sig, sources: result.sources, blocked: !!result.blocked });
      persist();
    } catch (e) {
      bubble.remove();
      state.history.pop(); // drop unanswered question so history stays paired
      persist();
      addBubble('error', e && e.message ? e.message : 'Network error. Please try again.');
    } finally {
      state.busy = false; send.disabled = false;
      input.focus();
    }
  }

  // ---------- Events ----------
  function setOpen(open) {
    state.open = open;
    panel.classList.toggle('open', open);
    launcher.setAttribute('aria-expanded', String(open));
    launcher.setAttribute('aria-label', open ? 'Close chat' : 'Open chat');
    setIcon(launcher, open ? 'x' : 'message-circle', 28);
    if (open) { setTimeout(function () { input.focus(); }, 50); scrollDown(); }
  }

  launcher.addEventListener('click', function () { setOpen(!state.open); });
  closeBtn.addEventListener('click', function () { setOpen(false); launcher.focus(); });
  clearBtn.addEventListener('click', function () { state.history = []; persist(); renderAll(); input.focus(); });
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); launcher.focus(); } });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = input.value; input.value = ''; input.style.height = '';
    ask(v);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  input.addEventListener('input', function () {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  });

  // Public API: window.AIChatbot.open(), .close(), .ask("question")
  window.AIChatbot = {
    open: function () { setOpen(true); },
    close: function () { setOpen(false); },
    ask: function (q) { setOpen(true); return ask(q); },
  };

  function mount() {
    document.body.appendChild(host);
    renderAll();
    if (opts.open) setOpen(true);
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();

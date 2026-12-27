/** Dashboard. Plain DOM code: visitor text is only ever set as textContent. */

const ICONS = {
  overview: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  questions: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  conversations: '<path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/><path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1"/>',
  contacts: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11"/>',
  content: '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>',
  install: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  out: '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
};

/** Icons are the constants above, parsed as XML and never mixed with data. */
function icon(name) {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return document.importNode(new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement, true);
}

/** h('p', { class: 'x', onclick }, 'text', node, ...) */
function h(tag, props = {}, ...children) {
  const svg = ['svg', 'g', 'rect', 'path', 'line', 'text'].includes(tag);
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const app = document.getElementById('app');
const saved = {
  get: (key) => { try { return sessionStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); } catch { /* storage blocked */ } },
};
// Kept for this browser tab only, and gone when it closes.
let token = saved.get('chatbot-admin') || '';
let bot = 'default';
let days = 30;
let overview = null;

const number = (n) => Number(n || 0).toLocaleString();
const percent = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
const date = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const shortDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const webLink = (url) => (/^https?:\/\//i.test(url || '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url.replace(/^https?:\/\//, '')) : null);

function toast(message) {
  document.querySelector('.toast')?.remove();
  const node = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(node);
  setTimeout(() => node.remove(), 4000);
}

async function request(method, path, body) {
  const url = new URL(`/api/admin${path}`, location.origin);
  url.searchParams.set('bot', bot);
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    token = '';
    saved.set('chatbot-admin', '');
    login('That token was not accepted.');
    throw new Error('signed-out');
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error?.message || 'Request failed.');
  return res;
}
const get = async (path) => (await request('GET', path)).json();
const send = async (method, path, body) => (await request(method, path, body)).json();

/** Run an action from a button: disable it meanwhile and report problems. */
function act(fn) {
  return async (event) => {
    event.preventDefault();
    const button = event.submitter || event.currentTarget;
    button.disabled = true;
    try {
      await fn(event);
    } catch (err) {
      if (err.message !== 'signed-out') toast(err.message);
    } finally {
      button.disabled = false;
    }
  };
}

// ---------- Sign in ----------
function login(message) {
  const field = h('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'token' });
  app.replaceChildren(
    h('div', { class: 'login' },
      h('h1', {}, 'AI Chatbot dashboard'),
      h('form', { onsubmit: act(async () => {
        token = field.value.trim();
        try {
          await get('/overview?days=1');
        } catch (err) {
          token = '';
          throw err;
        }
        saved.set('chatbot-admin', token);
        await shell();
      }) },
        h('label', {}, 'Admin token', field),
        h('p', { class: 'muted small' }, 'This is ADMIN_TOKEN in your .env file.'),
        message && h('p', { role: 'alert' }, message),
        h('button', { class: 'btn primary' }, 'Sign in'))));
  field.focus();
}

// ---------- Layout ----------
const TABS = [
  ['overview', 'Overview', overviewPage],
  ['questions', 'Unanswered', questionsPage],
  ['conversations', 'Conversations', conversationsPage],
  ['contacts', 'Contacts', contactsPage],
  ['content', 'Content', contentPage],
  ['install', 'Install', installPage],
];

async function shell() {
  overview = await get(`/overview?days=${days}`);
  const current = TABS.find(([id]) => id === location.hash.slice(1)) || TABS[0];
  const main = h('main', { tabindex: '-1' });
  const nav = h('nav', { class: 'side', 'aria-label': 'Dashboard' },
    h('div', { class: 'brand' }, 'AI Chatbot'),
    TABS.map(([id, label]) =>
      h('button', { class: 'tab', 'aria-current': id === current[0] ? 'page' : undefined, onclick: () => { location.hash = id; } },
        icon(id), label, id === 'contacts' && overview.stats.newLeads > 0 && h('span', { class: 'count' }, number(overview.stats.newLeads)))),
    h('button', { class: 'tab out', onclick: () => { token = ''; saved.set('chatbot-admin', ''); login(); } }, icon('out'), 'Sign out'));
  const picker = overview.bots.length > 1 && h('select', { 'aria-label': 'Chatbot', value: bot, onchange: (e) => { bot = e.target.value; refresh(); } },
    overview.bots.map((b) => h('option', { value: b.id, selected: b.id === bot }, `${b.siteName} (${b.id})`)));
  main.append(h('div', { class: 'top' }, h('h1', {}, current[1]), picker));
  main.append(...[await current[2]()].flat().filter(Boolean));
  app.replaceChildren(h('div', { class: 'shell' }, nav, main));
}

function refresh() {
  return shell().catch((err) => {
    if (err.message !== 'signed-out') toast(err.message);
  });
}
window.addEventListener('hashchange', () => token && refresh());

const panel = (title, ...children) => h('section', { class: 'panel' }, title && h('h2', {}, title), ...children);
const needsFull = () => h('p', { class: 'note' }, 'Message text is not being saved. To see what visitors ask, set ANALYTICS=full and restart. Emails, phone numbers and card numbers are masked before saving.');

// ---------- Overview ----------
function overviewPage() {
  const s = overview.stats;
  const real = s.answered + s.unanswered;
  const rated = s.helpful + s.notHelpful;
  const kpi = (label, value, detail) => h('div', { class: 'kpi' }, h('span', { class: 'muted small' }, label), h('b', {}, value), h('span', { class: 'muted small' }, detail));
  const range = h('select', { 'aria-label': 'Period', onchange: (e) => { days = Number(e.target.value); refresh(); } },
    [7, 30, 90].map((d) => h('option', { value: d, selected: d === days }, `Last ${d} days`)));
  const { provider, budget } = overview;
  return [
    h('div', { class: 'row' }, h('div', {}, range)),
    s.mode === 'off' && h('p', { class: 'note' }, 'Statistics are turned off (ANALYTICS=off).'),
    h('div', { class: 'kpis' },
      kpi('Messages', number(s.messages), s.conversations ? `${number(s.conversations)} conversations` : 'in this period'),
      kpi('Answered', percent(s.answered, real), `${number(s.unanswered)} without an answer`),
      kpi('Rated helpful', percent(s.helpful, rated), `${number(rated)} ratings`),
      kpi('Attacks blocked', number(s.blocked), 'prompt injection'),
      kpi('Answer time', s.medianLatencyMs === null ? '–' : `${(s.medianLatencyMs / 1000).toFixed(1)} s`, 'median, AI model')),
    panel('Questions per day', chart(s.daily)),
    panel('Setup', h('table', {}, h('tbody', {}, [
      ['AI model', provider.name === 'mock' ? 'Offline mode (no AI model)' : `${provider.name} / ${provider.model}`],
      ['Backup provider', provider.fallback || 'none'],
      ['Search', overview.semanticSearch ? 'keywords and meaning' : 'keywords'],
      ['Model calls today', budget.limit ? `${number(budget.used)} of ${number(budget.limit)}` : `${number(budget.used)}, no limit set`],
      ['Answers from cache', number(s.cached)],
      ['Contact form', overview.contact ? 'on' : 'off'],
    ].map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v)))))),
  ];
}

/** Stacked columns with a tooltip per day and the same numbers as a table. */
function chart(daily) {
  const W = 960, H = 200, left = 36, bottom = 24, top = 8;
  const peak = Math.max(...daily.map((d) => d.answered + d.unanswered));
  if (!peak) return h('p', { class: 'muted' }, 'No questions yet. They will show up here once visitors start chatting.');
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((s) => peak / s <= 4) || Math.ceil(peak / 4);
  const max = Math.ceil(peak / step) * step;
  const y = (v) => top + (H - top - bottom) * (1 - v / max);
  const band = (W - left) / daily.length;
  const width = Math.min(24, Math.max(2, band * 0.7));
  const svg = h('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'group', 'aria-label': 'Questions per day' });
  const labels = h('div', {});
  for (let v = 0; v <= max; v += step) {
    svg.append(h('line', { class: 'grid', x1: left, x2: W, y1: y(v), y2: y(v), 'vector-effect': 'non-scaling-stroke' }));
  }
  const tip = h('div', { class: 'tip', hidden: true });
  const column = (x, from, to, fill, rounded) => {
    const hi = y(to), lo = y(from), r = rounded ? Math.min(4, width / 2, lo - hi) : 0;
    return h('path', { fill, d: `M${x} ${lo}V${hi + r}Q${x} ${hi} ${x + r} ${hi}H${x + width - r}Q${x + width} ${hi} ${x + width} ${hi + r}V${lo}Z` });
  };
  daily.forEach((d, i) => {
    const center = left + band * (i + 0.5);
    const x = center - width / 2;
    const label = `${shortDay(d.day)}: ${number(d.answered)} answered, ${number(d.unanswered)} unanswered`;
    const show = () => {
      tip.textContent = label;
      tip.hidden = false;
      const half = tip.offsetWidth / 2, full = svg.clientWidth;
      tip.style.left = `${Math.min(Math.max((center / W) * full, half), full - half)}px`;
    };
    const hide = () => { tip.hidden = true; };
    const group = h('g', {}, h('rect', { class: 'day', x: center - band / 2, y: top, width: band, height: H - top - bottom, fill: 'transparent', tabindex: '0', role: 'img', 'aria-label': label, onfocus: show, onblur: hide }));
    group.addEventListener('pointerenter', show);
    group.addEventListener('pointerleave', hide);
    if (d.answered) group.append(column(x, 0, d.answered, 'var(--answered)', !d.unanswered));
    // A two pixel gap separates the segments.
    const gap = d.answered ? (2 * max) / (H - top - bottom) : 0;
    if (d.unanswered) group.append(column(x, Math.min(d.answered + gap, d.answered + d.unanswered * 0.9), d.answered + d.unanswered, 'var(--unanswered)', true));
    svg.append(group);
  });
  const axis = (text, x, yy, align) => {
    const node = h('span', { class: 'muted small' }, text);
    node.style.cssText = `position:absolute;left:${(100 * x) / W}%;top:${yy}px;transform:translate(${align},-50%);line-height:1;white-space:nowrap;pointer-events:none`;
    labels.append(node);
  };
  for (let v = 0; v <= max; v += step) axis(number(v), left - 8, y(v), '-100%');
  axis(shortDay(daily[0].day), left, H - 8, '0');
  axis(shortDay(daily.at(-1).day), W, H - 8, '-100%');
  const swatch = (color, text) => {
    const i = h('i');
    i.style.background = color;
    return h('span', {}, i, text);
  };
  return [
    h('div', { class: 'legend' }, swatch('var(--answered)', 'Answered'), swatch('var(--unanswered)', 'Unanswered')),
    h('div', { class: 'chart' }, svg, labels, tip),
    h('details', {}, h('summary', { class: 'small' }, 'Show as table'),
      h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Day'), h('th', { class: 'num' }, 'Answered'), h('th', { class: 'num' }, 'Unanswered'), h('th', { class: 'num' }, 'Blocked'))),
        h('tbody', {}, daily.toReversed().map((d) => h('tr', {}, h('td', {}, shortDay(d.day)), h('td', { class: 'num' }, number(d.answered)), h('td', { class: 'num' }, number(d.unanswered)), h('td', { class: 'num' }, number(d.blocked)))))))),
  ].flat();
}

// ---------- Unanswered questions ----------
async function questionsPage() {
  const { mode, questions } = await get(`/questions?days=${days}`);
  if (mode !== 'full') return needsFull();
  const intro = h('p', { class: 'muted' }, 'Questions the bot could not answer, or that visitors rated as not helpful. Write an answer and the bot knows it right away.');
  if (!questions.length) return [intro, panel(null, h('p', {}, `Nothing open from the last ${days} days.`))];
  return [intro, panel(null, h('div', { class: 'list' }, questions.map((q) => {
    const answer = h('textarea', { required: true, placeholder: 'Write the answer visitors should get' });
    const url = h('input', { placeholder: 'https://…' });
    const form = h('form', { hidden: true, onsubmit: act(async () => {
      await send('POST', '/questions/answer', { question: q.question, answer: answer.value, url: url.value.trim() });
      toast('Saved. The bot can answer this now.');
      await refresh();
    }) }, h('label', {}, 'Answer', answer), h('label', {}, 'Link to a page (optional)', url), h('div', {}, h('button', { class: 'btn primary' }, 'Save answer')));
    return h('div', { class: 'item' },
      h('div', { class: 'title' }, q.question),
      h('div', { class: 'row' },
        h('span', { class: 'muted small grow' }, `Asked ${q.count === 1 ? 'once' : `${number(q.count)} times`}, last on ${date(q.lastAsked)}`),
        h('button', { class: 'btn', onclick: () => { form.hidden = !form.hidden; if (!form.hidden) answer.focus(); } }, 'Answer'),
        h('button', { class: 'btn', onclick: act(async () => { await send('POST', '/questions/dismiss', { question: q.question }); await refresh(); }) }, 'Dismiss')),
      form);
  })))];
}

// ---------- Conversations ----------
async function conversationsPage() {
  const { mode, conversations } = await get('/conversations');
  if (mode !== 'full') return needsFull();
  if (!conversations.length) return panel(null, h('p', {}, 'No conversations yet.'));
  const list = panel(null, h('div', { class: 'list' }, conversations.map((c) =>
    h('button', { class: 'item', onclick: act(() => open(c)) },
      h('span', { class: 'title' }, c.firstQuestion || 'Conversation'),
      h('span', { class: 'row small muted' }, date(c.updatedAt), `${number(c.messages)} ${c.messages === 1 ? 'question' : 'questions'}`,
        c.unanswered > 0 && h('span', { class: 'tag' }, `${number(c.unanswered)} unanswered`), c.blocked > 0 && h('span', { class: 'tag' }, `${number(c.blocked)} blocked`))))));
  const holder = h('div', {}, list);
  async function open(c) {
    const { messages } = await get(`/conversations/${encodeURIComponent(c.id)}`);
    holder.replaceChildren(panel(null,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => holder.replaceChildren(list) }, 'Back'),
        h('span', { class: 'grow small muted' }, webLink(c.page)),
        h('button', { class: 'btn danger', onclick: act(async () => {
          if (!confirm('Delete this conversation and any contact request sent from it?')) return;
          await send('DELETE', `/conversations/${encodeURIComponent(c.id)}`);
          await refresh();
        }) }, 'Delete')),
      messages.map((m) => [
        h('div', { class: 'bubble me', dir: 'auto' }, m.question),
        h('div', { class: 'bubble', dir: 'auto' }, m.answer || 'No reply because of an error.',
          h('span', { class: 'small muted' }, [
            m.status === 'blocked' ? 'Blocked as an attack' : m.status === 'unanswered' ? 'No answer found' : m.sources.map((s) => s.title).join(', '),
            m.rating === 1 ? 'Rated helpful' : m.rating === -1 ? 'Rated not helpful' : '',
          ].filter(Boolean).join(' · '))),
      ]).flat()));
  }
  return holder;
}

// ---------- Contacts ----------
async function contactsPage() {
  const { enabled, leads } = await get('/leads');
  const off = !enabled && h('p', { class: 'note' }, 'The contact form is turned off (HANDOFF_ENABLED=false).');
  if (!leads.length) return [off, panel(null, h('p', {}, 'No messages yet. Visitors can write to you from the envelope button in the chat, or when the bot has no answer.'))];
  return [off, h('div', {}, h('button', { class: 'btn', onclick: act(async () => {
    const link = h('a', { href: URL.createObjectURL(await (await request('GET', '/leads.csv')).blob()), download: 'contacts.csv' });
    link.click();
    URL.revokeObjectURL(link.href);
  }) }, 'Download CSV')),
  panel(null, h('div', { class: 'list' }, leads.map((l) => h('div', { class: 'item' },
    h('div', { class: 'row' }, h('span', { class: 'title grow' }, l.name || l.email), h('span', { class: 'tag' }, l.status === 'new' ? 'New' : 'Done')),
    h('p', { class: 'text', dir: 'auto' }, l.message),
    h('div', { class: 'row small muted' }, date(l.createdAt), webLink(l.page)),
    h('div', { class: 'row' },
      h('a', { class: 'btn primary', href: `mailto:${encodeURIComponent(l.email)}` }, `Reply to ${l.email}`),
      h('button', { class: 'btn', onclick: act(async () => { await send('PATCH', `/leads/${l.id}`, { status: l.status === 'new' ? 'done' : 'new' }); await refresh(); }) }, l.status === 'new' ? 'Mark as done' : 'Reopen'),
      h('button', { class: 'btn danger', onclick: act(async () => { if (confirm('Delete this message?')) { await send('DELETE', `/leads/${l.id}`); await refresh(); } }) }, 'Delete'))))))];
}

// ---------- Content ----------
async function contentPage() {
  const c = await get('/content');
  const editor = h('div', {});
  function edit(page = {}, source) {
    const title = h('input', { required: true, value: page.title || '', maxlength: '300' });
    const url = h('input', { value: page.url || '', placeholder: 'https://…' });
    const text = h('textarea', { required: true, value: page.text || '' });
    editor.replaceChildren(panel(source ? 'Edit page' : 'New page', h('form', { onsubmit: act(async () => {
      await send('POST', '/content', { title: title.value, url: url.value.trim(), text: text.value, replaces: source });
      toast('Saved. The bot uses it now.');
      await refresh();
    }) }, h('label', {}, 'Title', title), h('label', {}, 'Text', text), h('label', {}, 'Link shown with answers (optional)', url),
    h('div', { class: 'row' }, h('button', { class: 'btn primary' }, 'Save page'), h('button', { class: 'btn', type: 'button', onclick: () => editor.replaceChildren() }, 'Cancel')))));
    title.focus();
  }

  const query = h('input', { type: 'search', 'aria-label': 'Test a question', placeholder: 'How much is shipping?' });
  const results = h('div', { class: 'list' });
  const notes = [...c.warnings, ...c.skipped.map((s) => `Skipped ${s}`)];
  return [
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', onclick: () => edit() }, 'Add page'),
      h('button', { class: 'btn', onclick: act(async () => { const r = await send('POST', '/reload'); toast(`Loaded ${number(r.files)} files.`); await refresh(); }) }, 'Reload files'),
      c.crawlUrl && h('button', { class: 'btn', onclick: act(async () => {
        toast('Reading your website. This can take a few minutes.');
        const r = await send('POST', '/crawl');
        toast(r.status === 'ok' ? `Read ${number(r.pages)} pages.` : `Could not read the website: ${r.error}`);
        await refresh();
      }) }, 'Read website again')),
    editor,
    notes.length > 0 && panel('Please check', h('ul', { class: 'small' }, notes.map((n) => h('li', {}, n)))),
    panel('Test a question', h('p', { class: 'muted small' }, 'Shows which parts of your content the bot would answer from.'),
      h('form', { class: 'row', onsubmit: act(async () => {
        const found = (await get(`/search?q=${encodeURIComponent(query.value)}`)).results;
        results.replaceChildren(...(found.length ? found.map((r) => h('div', { class: 'item' }, h('div', { class: 'title' }, [r.title, r.heading].filter(Boolean).join(' › ')), h('p', { class: 'text small muted' }, r.text.slice(0, 300))))
          : [h('p', {}, 'Nothing matches, so the bot would say it does not know.')]));
      }) }, h('div', { class: 'grow' }, query), h('button', { class: 'btn' }, 'Search')), results),
    panel(`${number(c.files)} files`, h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Title'), h('th', {}, 'File'), h('th', { class: 'num' }, 'Parts'), h('th', {}, ''))),
      h('tbody', {}, c.sources.map((s) => h('tr', {}, h('td', {}, s.title), h('td', { class: 'muted' }, s.source), h('td', { class: 'num' }, number(s.chunks)),
        h('td', {}, s.editable && h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: act(async () => edit(await get(`/content/file?source=${encodeURIComponent(s.source)}`), s.source)) }, 'Edit'),
          h('button', { class: 'btn danger', onclick: act(async () => {
            if (!confirm(`Delete "${s.title}"?`)) return;
            await send('DELETE', `/content?source=${encodeURIComponent(s.source)}`);
            await refresh();
          }) }, 'Delete'))))))))),
  ];
}

// ---------- Install ----------
function installPage() {
  const title = h('input', { value: 'Ask us anything' });
  const color = h('input', { type: 'color', value: '#4f46e5' });
  const theme = h('select', {}, [['auto', 'Match the visitor’s device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => h('option', { value: v }, l)));
  const position = h('select', {}, [['right', 'Right'], ['left', 'Left']].map(([v, l]) => h('option', { value: v }, l)));
  const suggestions = h('input', { placeholder: 'How much is shipping? | What is your return policy?' });
  const code = h('pre', { tabindex: '0' });
  const attr = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  function update() {
    const attributes = [['src', `${location.origin}/widget.js`], bot !== 'default' && ['data-bot', bot], ['data-title', title.value], ['data-color', color.value], ['data-theme', theme.value],
      position.value !== 'right' && ['data-position', position.value], suggestions.value.trim() && ['data-suggestions', suggestions.value.trim()]].filter(Boolean);
    code.textContent = `<script\n${attributes.map(([k, v]) => `  ${k}="${attr(v)}"`).join('\n')}\n  defer\n></script>`;
  }
  const form = h('form', { oninput: update, onsubmit: (e) => e.preventDefault() },
    h('label', {}, 'Title', title), h('label', {}, 'Color', color), h('label', {}, 'Theme', theme), h('label', {}, 'Side of the page', position), h('label', {}, 'Suggested questions, separated by |', suggestions));
  update();
  return [
    h('p', { class: 'muted' }, 'Paste this just before </body> on your website. Also add your website’s address to ALLOWED_ORIGINS on the server.'),
    panel('Your code', code, h('div', {}, h('button', { class: 'btn primary', onclick: act(async () => {
      if (!navigator.clipboard) throw new Error('Copying needs https. Select the code and copy it by hand.');
      await navigator.clipboard.writeText(code.textContent);
      toast('Copied.');
    }) }, 'Copy code'))),
    panel('Look', form),
  ];
}

if (token) refresh();
else login();

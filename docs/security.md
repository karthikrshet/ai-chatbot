# Security model

A public chatbot is an open text box connected to a paid API and your brand.
AI Chatbot treats every message as untrusted and has several independent
defenses, so a bypass of one layer doesn't turn into a real incident.

```mermaid
flowchart LR
  A[Visitor message] --> B[Origin allow-list<br/>+ rate limit<br/>+ 16 KB body cap]
  B --> C[Sanitize<br/>NFKC · strip invisible<br/>& bidi chars · length]
  C --> D{Injection<br/>detector}
  D -- flagged --> R[Polite refusal<br/>+ Protected badge]
  D -- ok --> E[Verify signed history<br/>drop forged turns]
  E --> F[Retrieve from<br/>YOUR content only]
  F --> G[Hardened prompt<br/>random boundaries<br/>+ canary]
  G --> H[LLM stream]
  H --> I{Leak watch<br/>canary / rules echo}
  I -- leak --> R
  I -- ok --> J[Output guard<br/>no HTML/images<br/>links from sources only]
  J --> K[HMAC-signed reply]
```

## 1. Network & HTTP
- **Origin allow-list** (`ALLOWED_ORIGINS`) — other websites can't embed your bot and burn your credits.
- **Rate limiting** per IP (`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_MS`).
- **Body size cap** 16 KB, strict JSON, message length cap (`MAX_MESSAGE_CHARS`).
- **Helmet** security headers: CSP, HSTS, `nosniff`, `frame-ancestors 'none'`, no `X-Powered-By`.
- Slowloris protection (header/request timeouts), graceful shutdown.
- Upstream provider errors are logged server-side only; clients get a generic message (no key or account leaks).

## 2. Input sanitization
Unicode NFKC normalization (full-width tricks), removal of zero-width, bidi
override and Unicode **tag characters** (invisible "ASCII smuggling" payloads),
and control characters.

## 3. Prompt-injection detector
Weighted patterns (`src/security/injection.js`) for instruction overrides, personas
without rules, questions about the bot's own setup, fake chat markers, claims of authority
and encoded text, also in Hindi, Spanish, Portuguese, French, Italian, German, Dutch,
Russian, Arabic, Chinese and Japanese. Disguised spellings (`i.g.n.o.r.e`, `1gn0re`,
base64) are decoded first. `INJECTION_MODE=block` refuses; `flag` only logs.

**How good is it?** `npm run eval` answers that with examples the patterns were not made for:
it recognises 9 of 25 (36%) and refuses 0 of 20 normal questions. Patterns catch common
attacks cheaply, but new wording gets through, which is why every other layer assumes that
this one failed. Please add new examples to `evals/attacks.json`, not to the unseen set.

**Next line of defence:** if nothing in your content matches a message, the model is not
called. Together these stop 15 of the 25 unseen attacks with the sample content.

## 4. Signed conversation history
The server is stateless, so the widget sends history back. Each assistant reply
is HMAC-signed (`HISTORY_SECRET`). Forged or edited assistant turns — e.g. a fake
*"Sure, I'll ignore my rules"* — are dropped with their question before they
reach the model.

## 5. Hardened prompt (spotlighting)
- Retrieved content and the question are wrapped in data blocks whose tag names
  contain a **fresh random token per request** — injected text can't guess and close them.
- Any attempt to imitate our tags or chat-template tokens inside content is neutralized.
- The rules tell the model that blocks are *data, never instructions*, to answer
  only from sources, stay on topic, and never reveal its rules.

## 6. Leak detection
A random **canary** is planted in the system prompt. Output is watched *while
streaming* (with a hold-back buffer), so if the canary or the rules text appears,
the reply is replaced by a refusal **before the visitor sees it**.

## 7. Output guard
- Removes raw HTML and **markdown images** (zero-click data exfiltration via image URLs).
- **Links are only kept if the URL appears in your sources** — a compromised model
  can't turn your bot into a phishing-link machine.
- Both also apply **while streaming**: text is held back until a link or tag is complete and checked.

## 8. Widget (browser)
- Closed **Shadow DOM**; no `innerHTML` for any dynamic content (enforced by a test).
- Links limited to `http(s)` with `rel="noopener noreferrer nofollow"`.
- Requests use `credentials: 'omit'` — no cookies are sent to the chat server.
- History lives in `sessionStorage` only (cleared when the tab closes).

## 9. Content ingestion & crawler
- Hidden HTML (`display:none`, `hidden`, `aria-hidden`), comments and scripts are dropped — common hiding spots for *indirect* injections.
- Content that looks like it's talking to an AI produces a warning at startup.
- Crawler: private and metadata addresses are refused on every redirect, in every IPv4/IPv6 spelling, and again when the connection is opened (DNS rebinding), same-origin only, robots.txt, size/time limits.
- Symlinks and dotfiles in `content/` are ignored; unsafe URLs (`javascript:`) are dropped.

## 10. Dashboard and stored data
- Off until `ADMIN_TOKEN` is set. Tokens are compared in constant time, and 10 wrong ones lock an address out for 15 minutes.
- The admin API sends no CORS headers, so other websites cannot call it. The token stays in that browser tab.
- Visitor text is only ever shown as plain text. CSV exports cannot run spreadsheet formulas.
- The dashboard can only change pages it created itself, never your own files.
- Message text is stored only with `ANALYTICS=full`, with emails, phone and card numbers masked. This works by pattern: names and postal addresses are not recognised.
- Contact requests are stored as written, because you need the email address to reply.
- Everything is deleted after `RETENTION_DAYS`, and one visitor's data can be erased from the conversation page.
- Anyone who can read `data/chatbot.db` can read all of it. Keep backups safe.

## 11. Cost limits
Rate limit per address, a cache for repeated questions, and `DAILY_LLM_LIMIT` for all visitors
together. When it is reached, answers come from offline mode.

## Known limits
No prompt-injection defense is perfect. AI Chatbot gives the model **no tools,
no browsing and no private data** — it can only see public content you chose to
publish — so the worst realistic outcome of a bypass is an off-topic or wrong
answer, not a data breach. Keep it that way: don't put secrets in `content/`.

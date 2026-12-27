# Changelog

## 2.1.0 — 2026-12-27

### New
- The dashboard is rebuilt with React and `lucide-react`. It opens with the questions that need your answer, asks the bot for you, previews the widget while you style it, and works as well on a phone as on a computer
- The chat widget has a cleaner look, a start screen with suggested questions, "Try again" after a lost connection, and uses your website's own font
- New demo shop

### Changed
- The default widget color is `#007a99`. Set `data-color` to keep the old `#4f46e5`
- `demo-dark.html` is gone: the demo follows the device's light or dark setting
- Only pages that match well are listed as sources

### Security
- A link with a very long or malformed label could skip the check for approved addresses
- HTML left over after removing nested tags is now removed too
- `npm run setup` no longer prints the dashboard token
- Settings are read by name, so secrets never travel with values that get logged

### Fixed
- iPhones zoomed in when tapping the chat input, and the keyboard could cover it
- The chat jumped to the end while a visitor was reading further up

## 2.0.0 — 2026-12-27

### Upgrading from 1.0
- **Node.js 22.13 or newer is required.** Docker users only need to rebuild.
- **The default OpenAI model is now `gpt-6-luna`.** `gpt-4o-mini` stops working on 14 January 2027. If your `.env` sets it, change it.
- `ADMIN_TOKEN` needs at least 16 characters.
- `ANALYTICS` is `basic` by default, which counts messages in `data/chatbot.db` without saving their text. Set `off` for the old behaviour.
- `createApp()` is now async, for those who use it in their own code.

### New
- Dashboard: statistics, unanswered questions you can answer on the spot, conversations, contact requests, content editor, search test and install code
- Contact form when the bot has no answer, with a signed webhook for Slack, Discord, Zapier and others
- PDF and Word files
- Search by meaning with embeddings, combined with keyword search
- Several bots on one server
- Retries and a backup AI provider
- Answer cache, daily limit for paid model calls
- Widget: ratings, copy, stop, automatic dark mode, invitation bubble, seven languages, right-to-left layout, readable text on any brand color
- Replies to greetings and thanks
- `npm run setup`, `npm run eval`, Prometheus metrics, browser tests

### Security
- Crawler: private addresses written as IPv4-mapped IPv6 (`http://[::ffff:127.0.0.1]/`) were not blocked, and DNS answers could change between check and connection
- Links that are not in your content could be visible for a moment while an answer was streaming
- The injection detector recognises more wording and more languages. On unseen attacks it went from 3 to 9 of 25

### Fixed
- Search did not work for Hindi, Tamil, Bengali and other languages with vowel signs, nor for Chinese, Japanese and Thai
- Visible content was dropped when a CSS class contained "hidden", such as `overflow-hidden`
- Long conversations failed with "Request is too large"
- Sitemap indexes, the default in WordPress and Shopify, were ignored
- "ship" did not match "shipping"
- The demo page did not load styles over plain http on a local network

## 1.0.0 — 2026-12-14

First public release.

- Embeddable chat widget: one `<script>` tag, Shadow DOM, Lucide icons, light/dark themes, mobile full-screen, suggestions, sources, streaming
- Answers only from your content: Markdown, HTML, TXT and JSON with BM25 retrieval
- Website crawler with robots.txt, sitemap, SSRF guard and scheduled re-crawls
- Providers: offline mock, OpenAI (and compatible APIs), Anthropic Claude, Ollama
- Layered prompt-injection defense: sanitization, detector, signed history, spotlighted prompt, canary leak detection, output link allow-list
- Origin allow-list, rate limiting, security headers, admin endpoints with token
- React example with `lucide-react`
- Docker image, CI (Node 20/22), CodeQL, Dependabot
- 140+ tests

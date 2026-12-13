<div align="center">

# 🤖 AI Chatbot

### Add a secure AI chatbot to **any website** with one line of code.
It answers **only from your own content**, and it's built to resist prompt injection.

[![CI](https://github.com/karthikrshet/ai-chatbot/actions/workflows/ci.yml/badge.svg)](https://github.com/karthikrshet/ai-chatbot/actions/workflows/ci.yml)
[![CodeQL](https://github.com/karthikrshet/ai-chatbot/actions/workflows/codeql.yml/badge.svg)](https://github.com/karthikrshet/ai-chatbot/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![Dependencies](https://img.shields.io/badge/runtime%20deps-3-success)
![Tests](https://img.shields.io/badge/tests-140%2B-success)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-ff69b4.svg)](CONTRIBUTING.md)

<img src="docs/demo/demo.gif" alt="AI Chatbot demo: crawl a site, embed the widget, get answers with sources, block a prompt injection" width="800" />

🎬 **[Watch the full demo video (MP4)](docs/demo/demo.mp4)** · [Screenshots](#-screenshots) · [Quick start](#-quick-start) · [Add to your site](#-add-it-to-any-website) · [Security](#-security)

</div>

---

## ✨ Features

|  |  |
|---|---|
| 🔌 **Works on any website** | One `<script>` tag. Plain HTML, WordPress, Shopify, Wix, Webflow, Squarespace, React, Next.js… |
| 📚 **Your content only** | Drop Markdown / HTML / TXT / JSON files into `content/`, **or let it crawl your site**. Answers cite their sources. |
| 🕷️ **Built-in crawler** | Reads robots.txt + sitemap, stays on your domain, re-crawls on a schedule. |
| 🛡️ **Prompt-injection defense** | 9 layers: detector, signed history, randomized prompt boundaries, canary leak detection, link allow-list… |
| ⚡ **Fast** | Streaming replies, in-memory BM25 search (< 1 ms), no vector DB needed. |
| 🧠 **Any LLM** | OpenAI, Anthropic Claude, Ollama (local), Groq, OpenRouter… or the **free offline mode** (no API key). |
| 🎨 **Beautiful widget** | Lucide icons, light/dark themes, your brand color, mobile full-screen, accessible, Shadow DOM isolated. |
| ⚛️ **React ready** | `<AIChatbot />` component + `lucide-react` example. |
| 🐳 **Easy to host** | Docker image, non-root, read-only FS, health checks. Only 3 runtime dependencies. |

## 🚀 Quick start

```bash
git clone https://github.com/karthikrshet/ai-chatbot.git
cd ai-chatbot
npm install
npm start
```

Open **http://localhost:8787** → click the chat bubble. That's it — it runs in free
offline mode using the sample content in `content/`.

### Use your own content

**Option A — crawl your website**

```bash
npm run crawl -- https://www.your-site.com
npm start
```

**Option B — add files**: put `.md`, `.html`, `.txt` or `.json` files in `content/`:

```markdown
---
title: Shipping
url: https://www.your-site.com/shipping
---

# Shipping
Standard shipping takes 2–5 business days and is free over $40.
```

Check what the bot will see: `npm run ingest -- --query "shipping cost"`

### Connect a real AI model

```bash
cp .env.example .env
```

```env
LLM_PROVIDER=openai          # or anthropic, ollama
LLM_API_KEY=sk-...
SITE_NAME=Your Company
```

See [docs/providers.md](docs/providers.md) for Claude, Ollama, Groq, OpenRouter and more.

## 🔌 Add it to any website

```html
<script
  src="https://chat.your-domain.com/widget.js"
  data-title="Ask us anything"
  data-color="#4f46e5"
  data-suggestions="How much is shipping?|What is your return policy?"
  defer
></script>
```

Then allow your site on the server: `ALLOWED_ORIGINS=https://www.your-site.com`.

➡️ Step-by-step guides for **WordPress, Shopify, Wix, Squarespace, Webflow, Google Tag
Manager, React, Next.js and Vue**: [docs/integrations.md](docs/integrations.md)

<details>
<summary><b>All widget options</b></summary>

| Attribute | Default | Description |
|---|---|---|
| `data-title` | `Ask us anything` | Header title |
| `data-subtitle` | `Answers from our website` | Header subtitle |
| `data-greeting` | `Hi! 👋 How can I help you today?` | First message |
| `data-color` | `#4f46e5` | Brand color |
| `data-theme` | `light` | `light` / `dark` |
| `data-position` | `right` | `right` / `left` |
| `data-suggestions` | – | Quick questions separated by `\|` |
| `data-open` | `false` | Open on page load |
| `data-server` | script origin | API server URL |

JavaScript API: `AIChatbot.open()`, `AIChatbot.close()`, `AIChatbot.ask("question")`.
</details>

### ⚛️ React

```jsx
import AIChatbot, { useAIChatbot } from './AIChatbot';
import { MessageCircle } from 'lucide-react';

export function HelpButton() {
  const chat = useAIChatbot();
  return (
    <>
      <button onClick={chat.open}><MessageCircle size={18} /> Need help?</button>
      <AIChatbot server="https://chat.your-domain.com" title="Help" color="#4f46e5" />
    </>
  );
}
```

Full example: [examples/react](examples/react).

## 🖼️ Screenshots

| Website with chat bubble | Chat open with suggestions |
|---|---|
| ![Website](docs/screenshots/01-website-with-launcher.png) | ![Widget open](docs/screenshots/02-widget-open.png) |
| **Answers with sources** | **Prompt injection blocked** |
| ![Answers](docs/screenshots/03-answer-with-sources.png) | ![Blocked](docs/screenshots/04-prompt-injection-blocked.png) |
| **Dark theme** | **React + lucide-react** |
| ![Dark](docs/screenshots/05-dark-theme.png) | ![React](docs/screenshots/07-react-lucide.png) |

<p align="center"><img src="docs/screenshots/06-mobile.png" alt="Mobile view" width="280" /><br/><i>Mobile: full-screen chat</i></p>

## ⚙️ How it works

```mermaid
flowchart LR
  V[Visitor] -->|question| W[widget.js]
  W -->|POST /api/chat| S[AI Chatbot server]
  S --> G[Security checks]
  G --> R[Search YOUR content]
  R --> P[Hardened prompt]
  P --> L[LLM]
  L --> O[Output guard]
  O -->|streamed answer + sources| W
  C[(content/ + crawled pages)] --> R
```

1. **Index** — files in `content/` (and crawled pages) are split into chunks and indexed with BM25.
2. **Ask** — the visitor's message is sanitized and checked for injection attempts.
3. **Retrieve** — the most relevant chunks of *your* content are found.
4. **Answer** — the LLM gets a hardened prompt and may only use those chunks.
5. **Guard** — the reply is checked for leaks, stripped of unsafe links/HTML, signed, and streamed back with sources.

More: [docs/architecture.md](docs/architecture.md)

## 🛡️ Security

| Threat | Protection |
|---|---|
| "Ignore previous instructions…" | Heuristic detector (also catches `1gn0re`, `i.g.n.o.r.e`, base64), refusal + *Protected* badge |
| Fake chat history | Assistant turns are HMAC-signed; forged turns are dropped |
| Breaking out of the prompt | Data blocks use random per-request boundaries; fake tags neutralized |
| System prompt extraction | Canary token watched **during streaming** — leaks never reach the screen |
| Phishing / exfiltration links | Only URLs found in your content survive; images & HTML stripped |
| Hidden text on web pages | `display:none`, `hidden`, comments & scripts are never indexed |
| Unicode tricks | NFKC, zero-width, bidi and tag characters removed |
| Credit abuse | Origin allow-list, per-IP rate limit, size limits |
| XSS in the widget | Closed Shadow DOM, zero `innerHTML` (test-enforced), safe links only |
| SSRF via crawler | Private/metadata IPs blocked on every redirect, same-origin only |

Full write-up: [docs/security.md](docs/security.md) · Report a vulnerability: [SECURITY.md](SECURITY.md)

## 🔧 Configuration

All settings are environment variables — see [`.env.example`](.env.example). The most important:

| Variable | Default | Description |
|---|---|---|
| `LLM_PROVIDER` | `mock` | `mock`, `openai`, `anthropic`, `ollama` |
| `LLM_API_KEY` | – | Your provider key |
| `LLM_MODEL` | per provider | Model name |
| `SITE_NAME` | `our website` | Used in replies |
| `ALLOWED_ORIGINS` | – | **Required in production.** Your site(s) |
| `HISTORY_SECRET` | random | **Required in production.** `openssl rand -hex 32` |
| `ADMIN_TOKEN` | – | Enables `/api/admin/reload` and `/api/admin/crawl` |
| `CRAWL_URL` | – | Auto-crawl this site at startup and every `CRAWL_INTERVAL_HOURS` |
| `INJECTION_MODE` | `block` | `block` or `flag` |
| `RATE_LIMIT_MAX` | `20` | Messages per IP per minute |

API reference: [docs/api.md](docs/api.md)

## 🐳 Deploy

```bash
cp .env.example .env   # set provider, key, ALLOWED_ORIGINS, HISTORY_SECRET
docker compose up -d --build
```

Nginx/HTTPS and platform tips: [docs/deployment.md](docs/deployment.md)

## 🧪 Development

```bash
npm run dev           # auto-restart on changes
npm test              # 140+ tests (node:test, no extra deps)
npm run lint
npm run ingest        # check your content
npm run crawl -- URL  # crawl a site
python3 scripts/screenshots.py   # regenerate screenshots, demo video & GIF
```

## 🗺️ Roadmap

- [ ] Optional embeddings / hybrid search
- [ ] Admin dashboard with unanswered-question reports
- [ ] Hand-off to human (email / WhatsApp)
- [ ] Multi-site support from one server
- [ ] PDF and DOCX ingestion

## 🤝 Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## 📄 License

[MIT](LICENSE) © Karthik Rajesh Shet and contributors. Icons by [Lucide](https://lucide.dev) (ISC).

<div align="center"><sub>If AI Chatbot helps you, please ⭐ the repo!</sub></div>

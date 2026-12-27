<div align="center">

# AI Chatbot

**Add an AI chatbot to any website with one script tag.**
It answers from your own content, shows its sources, and tells you what it could not answer.

[![CI](https://github.com/karthikrshet/ai-chatbot/actions/workflows/ci.yml/badge.svg)](https://github.com/karthikrshet/ai-chatbot/actions/workflows/ci.yml)
[![CodeQL](https://github.com/karthikrshet/ai-chatbot/actions/workflows/codeql.yml/badge.svg)](https://github.com/karthikrshet/ai-chatbot/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D22.13-brightgreen)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-ff69b4.svg)](CONTRIBUTING.md)

<img src="docs/demo/demo.gif" alt="A visitor asks the chatbot questions, the owner answers an open question in the dashboard, and the chatbot knows the answer" width="800" />

[Demo video](docs/demo/demo.mp4) · [Quick start](#quick-start) · [Add it to your site](#add-it-to-your-website) · [Dashboard](#dashboard) · [Security](#security)

</div>

## What it does

| | |
|---|---|
| **Works on any website** | HTML, WordPress, Shopify, Wix, Webflow, Squarespace, React, Next.js and more |
| **Answers from your content** | Markdown, HTML, text, JSON, **PDF and Word** files, or let the crawler read your website |
| **Gets better over time** | The dashboard lists questions the bot could not answer. Answer one and the bot knows it right away |
| **Hands over to a person** | Visitors can leave a message; you get it in the dashboard, Slack, Discord, Zapier or your own server |
| **Any AI model** | OpenAI, Claude, Ollama, Groq, OpenRouter… with retries and a backup provider. Or offline mode, free and without a key |
| **Private by default** | Self-hosted. Message text is only saved if you turn that on, with emails, phone and card numbers masked |
| **Keeps costs in check** | Answer cache, limits per visitor and a daily limit on paid model calls |
| **Speaks your visitors' language** | Widget in English, Hindi, Spanish, French, German, Portuguese and Arabic (right to left) |
| **Several websites, one server** | Each bot has its own content, look and allowed websites |

## Quick start

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
git clone https://github.com/karthikrshet/ai-chatbot.git
cd ai-chatbot
npm install
npm start
```

Open <http://localhost:8787> and click the chat bubble. This runs in offline mode with sample content.

To set it up for your own website, answer a few questions:

```bash
npm run setup
npm start
```

This creates `.env` with strong secrets. Your dashboard is at <http://localhost:8787/admin/>; sign in with the `ADMIN_TOKEN` from that file.

### Your content

Use any mix of these:

- **Crawl your website:** `npm run crawl -- https://www.your-site.com`, or set `CRAWL_URL` to do it automatically every day ([guide](docs/crawler.md)).
- **Add files** to `content/`: `.md`, `.html`, `.txt`, `.json`, `.pdf` or `.docx`.
- **Write pages in the dashboard**, no files needed.

Then check what the bot would find: `npm run ingest -- --query "shipping cost"`

### Your AI model

```env
LLM_PROVIDER=openai          # or anthropic, ollama
LLM_API_KEY=sk-...
```

All options, including a backup provider and search by meaning: [docs/providers.md](docs/providers.md)

> Offline mode quotes sentences from your content. It is good for trying things out; a real model understands questions better and writes better answers.

## Add it to your website

```html
<script
  src="https://chat.your-domain.com/widget.js"
  data-title="Ask us anything"
  data-color="#007a99"
  data-theme="auto"
  data-suggestions="How much is shipping?|What is your return policy?"
  defer
></script>
```

Then allow your website on the server: `ALLOWED_ORIGINS=https://www.your-site.com`

The dashboard's **Setup** page writes this code for you, with a live preview. Step-by-step guides for each platform and all options are in [docs/integrations.md](docs/integrations.md).

**React:** copy [`AIChatbot.jsx`](examples/react/src/AIChatbot.jsx) and use `<AIChatbot server="https://chat.your-domain.com" />`. There is a [complete example](examples/react) with `lucide-react`.

## Dashboard

Set `ADMIN_TOKEN` and open `/admin/`. It starts with the questions your chatbot could not answer.

| Write an answer once, and the chatbot knows it | Choose a look and copy the code |
|---|---|
| ![Open questions with a form to answer the first one](docs/screenshots/09-answer-questions.png) | ![Settings for title, color and theme next to a live preview of the chat](docs/screenshots/11-setup.png) |

<details>
<summary>The whole start page, with numbers</summary>

![Open questions, share of answered questions, ratings, and a chart of questions per day](docs/screenshots/08-dashboard.png)

</details>

You can also read chats, reply to messages, edit content and ask the bot a test question. Seeing what visitors ask needs `ANALYTICS=full`; please mention it in your privacy policy.

## Screenshots

| | |
|---|---|
| ![Answer with sources](docs/screenshots/03-answer-with-sources.png) | ![Prompt injection refused](docs/screenshots/04-prompt-injection-blocked.png) |
| ![Contact a person when there is no answer](docs/screenshots/10-talk-to-a-person.png) | ![Dark theme](docs/screenshots/05-dark-theme.png) |

<p align="center"><img src="docs/screenshots/06-mobile.png" alt="Full-screen chat on a phone" width="260" /></p>

The coffee shop and all numbers in the screenshots are made up.

## How it works

```mermaid
flowchart LR
  V[Visitor] -->|question| W[widget.js]
  W --> S[Security checks]
  S --> R[Search your content]
  R -->|nothing found| F[Fallback + contact form]
  R --> P[Protected prompt]
  P --> L[AI model]
  L --> O[Output checks]
  O -->|answer + sources| W
  S & F & O --> D[(Dashboard)]
  D -->|your answers| C[(Content)]
  C --> R
```

More in [docs/architecture.md](docs/architecture.md).

## Security

A public chatbot is an open text box connected to a paid API, so there are several independent layers:

- **Before the model:** website allow-list, rate limits, hidden-character removal, an injection detector, and signed chat history that cannot be forged. If nothing in your content matches, the model is not called at all.
- **In the prompt:** content and questions are marked as data, with random boundaries for every request.
- **After the model:** leaks of the hidden prompt are caught while streaming, and links that are not in your content are removed before anyone sees them.
- **Everything else:** no `innerHTML` in the widget, a crawler that cannot reach private networks, and a read-only, non-root container.

**No chatbot is impossible to trick, and we measure this one.** `npm run eval` checks 25 attacks that were written after the detector was finished:

| 25 unseen attacks | |
|---|---|
| Recognised by the detector | 9 (36%) |
| Stopped before reaching the model | 15 (60%) |
| Normal questions wrongly refused | 0 of 20 |

The rest reach the model, where the other layers limit what can happen: the model has no tools, no private data and cannot show unapproved links. So the realistic worst case is a wrong or off-topic answer. Details: [docs/security.md](docs/security.md). To report a problem: [SECURITY.md](SECURITY.md).

## Settings

The most important ones; the rest are explained in [`.env.example`](.env.example).

| Variable | Default | |
|---|---|---|
| `ALLOWED_ORIGINS` | – | Your website addresses. **Required in production** |
| `HISTORY_SECRET` | random | Signs chat history. **Required in production** |
| `ADMIN_TOKEN` | – | Turns on the dashboard. At least 16 characters |
| `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL` | `mock` | Your AI model |
| `LLM_FALLBACK_PROVIDER` | – | Used when the first provider is down |
| `EMBEDDINGS_PROVIDER` | off | Search by meaning, not only by words |
| `CRAWL_URL` | – | Website to read automatically |
| `ANALYTICS` | `basic` | `off`, `basic` (numbers only) or `full` (also questions and answers) |
| `RETENTION_DAYS` | `90` | Older records are deleted |
| `DAILY_LLM_LIMIT` | no limit | Most paid model calls per day |
| `HANDOFF_WEBHOOK_URL` | – | Where to send contact requests |
| `BOTS_FILE` | – | More than one bot ([example](bots.example.json)) |

## Deploy

```bash
npm run setup
docker compose up -d --build
```

HTTPS, Nginx and backups: [docs/deployment.md](docs/deployment.md). Upgrading from version 1: [CHANGELOG.md](CHANGELOG.md).

## Development

```bash
npm run dev                     # restarts on changes
npm test                        # unit and API tests
npm run eval                    # answer quality and attack detection
npm run build:dashboard         # after changes in dashboard/
python3 e2e/test_browser.py     # widget and dashboard in a real browser
```

Guides: [API](docs/api.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)

## License

[MIT](LICENSE) © Karthik Rajesh Shet and contributors. Icons by [Lucide](https://lucide.dev) (ISC). Fonts: Anek and Gabarito (OFL).

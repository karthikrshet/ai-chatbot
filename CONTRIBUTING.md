# Contributing to AI Chatbot

Thanks for helping! 🎉

## Setup

```bash
git clone https://github.com/karthikrshet/ai-chatbot.git
cd ai-chatbot
npm install
npm run dev          # http://localhost:8787 — uses the offline mock provider
```

## Before you open a PR

```bash
npm run lint
npm test
```

- Keep runtime dependencies minimal (currently 3). Discuss new ones in an issue first.
- Every security-relevant change needs a test (see `test/injection.test.js`, `test/service.test.js`).
- The widget (`public/widget.js`) must stay dependency-free, ES5-friendly and must
  **never** use `innerHTML` for dynamic content — a test enforces this.
- Use clear commit messages, e.g. `feat(crawler): …`, `fix(widget): …`, `docs: …`.

## Regenerating screenshots, demo video and GIF

```bash
pip install playwright && python -m playwright install chromium
python3 scripts/screenshots.py
```

## Code of Conduct

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

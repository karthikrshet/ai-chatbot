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
npm run eval                    # if you touched search, answers or the detector
python3 e2e/test_browser.py     # if you touched the widget or dashboard
```

- Keep runtime dependencies minimal (3, plus an optional one for PDFs). Discuss new ones in an issue first.
- Every security-relevant change needs a test (see `test/injection.test.js`, `test/service.test.js`).
- The widget (`public/widget.js`) must stay dependency-free and must
  **never** use `innerHTML`. A test enforces this.
- The dashboard lives in `dashboard/`. For live changes run the server with an `ADMIN_TOKEN`, then `npm install && npm run dev`
  there. Run `npm run build:dashboard` and commit `public/admin/` with your change.
- New widget texts need a translation in every language. A test checks this too.
- Add attack examples to `evals/attacks.json`. Leave `attacks-heldout.json` alone: it shows how
  the detector does on attacks it has not seen.
- Use clear commit messages, e.g. `feat(crawler): …`, `fix(widget): …`, `docs: …`.

## Regenerating screenshots, demo video and GIF

```bash
pip install playwright && python -m playwright install chromium
python3 scripts/screenshots.py
```

## Code of Conduct

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

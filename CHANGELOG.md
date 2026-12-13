# Changelog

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

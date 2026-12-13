# Architecture

```mermaid
flowchart TB
  subgraph Browser["Your website (any platform)"]
    W["widget.js<br/>Shadow DOM · Lucide icons"]
  end
  subgraph Server["AI Chatbot server (Node.js)"]
    API["Express API<br/>helmet · CORS · rate limit"]
    SEC["Security layer<br/>sanitize · detect · sign · guard"]
    KB["Knowledge base<br/>BM25 index in memory"]
    LLM["LLM adapter<br/>mock · OpenAI · Claude · Ollama"]
  end
  C["content/<br/>.md .html .txt .json"]
  CR["Crawler<br/>robots.txt · sitemap · SSRF guard"]
  SITE["Your public website"]

  W -- "POST /api/chat (SSE)" --> API
  API --> SEC --> KB
  SEC --> LLM
  C --> KB
  SITE --> CR --> C
```

## Project layout

```
src/
  server.js            entry point (config validation, auto-crawl, graceful shutdown)
  app.js               Express app: routes, headers, CORS, rate limit, errors
  config.js            env → config, validation
  chat/service.js      the chat pipeline
  knowledge/           tokenizer, HTML→text, chunker, BM25 index, file loader
  security/            sanitize, injection detector, prompt builder, output guard, history signing, CORS
  llm/                 providers + SSE parser
  crawler/             crawler, robots.txt, SSRF guard
public/
  widget.js            embeddable widget (no dependencies)
  demo*.html           demo pages
scripts/               ingest report, crawl CLI, lint, screenshots/video
examples/react/        React + lucide-react example
test/                  node:test suite (140+ tests)
```

## Why BM25 and not embeddings?
For a website's own content (tens to thousands of pages), keyword retrieval with
good chunking is fast (sub-millisecond), needs no extra API calls or vector
database, and keeps your content on your server. The retriever is isolated in
`src/knowledge/bm25.js`, so swapping in embeddings later is straightforward.

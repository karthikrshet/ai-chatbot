# Website crawler

Don't want to copy content by hand? Let AI Chatbot read your website.

```bash
npm run crawl -- https://www.your-site.com
npm run crawl -- https://www.your-site.com --max 200 --include /docs,/help --exclude /blog,/cart
```

Pages are saved as Markdown (with their real URL, so answers can link back) in
`content/_crawled/`. Restart the server or call the reload endpoint afterwards.

## Automatic crawling

Set `CRAWL_URL` and the server crawls at startup and then every
`CRAWL_INTERVAL_HOURS` (default 24), reloading the knowledge base when done:

```env
CRAWL_URL=https://www.your-site.com
CRAWL_MAX_PAGES=100
CRAWL_INTERVAL_HOURS=24
CRAWL_INCLUDE=/docs,/help
CRAWL_EXCLUDE=/blog
```

Trigger a crawl on demand:

```bash
curl -X POST https://chat.your-domain.com/api/admin/crawl -H "Authorization: Bearer $ADMIN_TOKEN"
```

## How it works

1. Reads `robots.txt` and follows its rules for `AIChatbot-Crawler` / `*`.
2. Seeds the queue from your `sitemap.xml` (or the `Sitemap:` lines in robots.txt), including sitemap indexes as used by WordPress and Shopify.
3. Follows links breadth-first — **same origin only**, never other websites.
4. Skips images, PDFs, CSS/JS, `rel="nofollow"` links and pages with `<meta name="robots" content="noindex">`.
5. Extracts the main content (`<main>`/`<article>`), dropping nav, header, footer,
   scripts and **hidden elements** (a common place for planted prompt injections).
6. Writes everything to a temp folder and swaps it in atomically.

## Safety limits

| Protection | Detail |
|---|---|
| SSRF guard | Refuses URLs resolving to private/loopback/link-local IPs (e.g. `169.254.169.254` cloud metadata), checked on **every redirect hop** and again when the connection is opened |
| Same-origin | Never leaves the starting domain |
| Size cap | 2 MB per page, 10 s timeout, max 5 redirects |
| Politeness | 500 ms delay between requests (`CRAWL_DELAY_MS`) |
| Page cap | `CRAWL_MAX_PAGES` (default 50) |
| Injection scan | Crawled text that looks like instructions to an AI is logged as a warning |

For local testing against `localhost`, use `--allow-private` (CLI) or
`CRAWL_ALLOW_PRIVATE=true`. Never enable this in production.

# Add AI Chatbot to any website

AI Chatbot works on **any** website that lets you add a `<script>` tag. Replace
`https://chat.your-domain.com` with the address of your running AI Chatbot server,
and add your site's address to `ALLOWED_ORIGINS` on the server.

## The snippet

```html
<script
  src="https://chat.your-domain.com/widget.js"
  data-title="Ask us anything"
  data-color="#007a99"
  defer
></script>
```

## Widget options

| Attribute | Default | Description |
|---|---|---|
| `data-bot` | – | Which bot to use, if the server runs several |
| `data-lang` | page language | `en`, `hi`, `es`, `fr`, `de`, `pt` or `ar`. Texts you set yourself are not translated |
| `data-title` | `Ask us anything` | Header title |
| `data-subtitle` | `Answers from our website` | Header subtitle |
| `data-greeting` | `Hi! How can I help you today?` | First message |
| `data-placeholder` | `Type your question…` | Input placeholder |
| `data-color` | `#007a99` | Brand color (hex) |
| `data-theme` | `light` | `light`, `dark` or `auto` (follows the visitor's device) |
| `data-position` | `right` | `right` or `left` |
| `data-suggestions` | – | Quick questions, separated by `\|` (max 4) |
| `data-nudge` | – | Short invitation shown next to the bubble after 4 seconds, once per visit |
| `data-open` | `false` | Open automatically on page load |
| `data-server` | script origin | API server, if different from where `widget.js` is hosted |

The same options can be set on the server under `widget` in `BOTS_FILE`. Options on
the script tag win.

The chat uses your website's font.

### JavaScript API

```js
window.AIChatbot.open();
window.AIChatbot.close();
window.AIChatbot.ask('How much is shipping?');
```

---

## Platform guides

### Plain HTML
Paste the snippet just before `</body>` on every page (or in your shared footer/layout).

### WordPress
**Option A:** *Appearance → Theme File Editor → footer.php* → paste before `</body>`.
**Option B (recommended):** install a header/footer plugin such as *WPCode* →
*Code Snippets → Header & Footer → Footer* → paste → Save.

### Shopify
*Online Store → Themes → ⋯ → Edit code → layout/theme.liquid* → paste before `</body>` → Save.

### Wix
*Settings → Custom code → + Add custom code* → paste → *Load code on: All pages*, *Place code in: Body – end*.

### Squarespace
*Settings → Advanced → Code injection → Footer* → paste → Save.

### Webflow
*Project settings → Custom code → Footer code* → paste → Save → Publish.

### Google Tag Manager
New *Custom HTML* tag → paste the snippet → trigger *All Pages* → Publish.

### React / Vite / CRA
Use the ready-made component in [`examples/react`](../examples/react):

```jsx
import AIChatbot from './AIChatbot';

<AIChatbot server="https://chat.your-domain.com" title="Help" color="#007a99" />
```

### Next.js (App Router)

```jsx
// app/layout.jsx
import Script from 'next/script';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          src="https://chat.your-domain.com/widget.js"
          data-title="Ask us anything"
          data-color="#007a99"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
```

### Vue / Nuxt
Add the snippet to `index.html` (Vue) or `app.head.script` in `nuxt.config` (Nuxt).

### Content Security Policy on your site
If your site sends a CSP header, allow the chat server:

```
script-src  'self' https://chat.your-domain.com;
connect-src 'self' https://chat.your-domain.com;
```

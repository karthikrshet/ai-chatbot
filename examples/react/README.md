# SiteSage + React example

A Vite + React app that embeds SiteSage with a `<SiteSageChat />` component and
custom buttons built with [`lucide-react`](https://lucide.dev/guide/packages/lucide-react).

```bash
# 1. start SiteSage in the repo root
npm install && npm start            # http://localhost:8787

# 2. start this example
cd examples/react
cp .env.example .env
npm install
npm run dev                         # http://localhost:5173
```

In production add your React app's origin to `ALLOWED_ORIGINS` on the server.

## Use it in your own app

Copy [`src/SiteSageChat.jsx`](src/SiteSageChat.jsx) into your project:

```jsx
import SiteSageChat, { useSiteSage } from './SiteSageChat';
import { MessageCircle } from 'lucide-react';

function Help() {
  const chat = useSiteSage();
  return (
    <>
      <button onClick={chat.open}><MessageCircle size={18} /> Need help?</button>
      <SiteSageChat server="https://chat.example.com" title="Help" color="#4f46e5" />
    </>
  );
}
```

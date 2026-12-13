# AI Chatbot + React example

A Vite + React app that embeds AI Chatbot with a `<AIChatbot />` component and
custom buttons built with [`lucide-react`](https://lucide.dev/guide/packages/lucide-react).

```bash
# 1. start AI Chatbot in the repo root
npm install && npm start            # http://localhost:8787

# 2. start this example
cd examples/react
cp .env.example .env
npm install
npm run dev                         # http://localhost:5173
```

In production add your React app's origin to `ALLOWED_ORIGINS` on the server.

## Use it in your own app

Copy [`src/AIChatbot.jsx`](src/AIChatbot.jsx) into your project:

```jsx
import AIChatbot, { useAIChatbot } from './AIChatbot';
import { MessageCircle } from 'lucide-react';

function Help() {
  const chat = useAIChatbot();
  return (
    <>
      <button onClick={chat.open}><MessageCircle size={18} /> Need help?</button>
      <AIChatbot server="https://chat.example.com" title="Help" color="#4f46e5" />
    </>
  );
}
```

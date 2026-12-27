import { useEffect } from 'react';

/**
 * Drop-in React component that loads the AI Chatbot widget.
 *
 *   <AIChatbot server="https://chat.example.com" title="Help" color="#007a99" />
 *
 * The widget renders in its own Shadow DOM, so it never clashes with your
 * app's CSS. Use `useAIChatbot()` to open it or ask a question from anywhere.
 */
export default function AIChatbot({
  server,
  bot,
  lang,
  nudge,
  title,
  subtitle,
  greeting,
  color,
  theme,
  position,
  suggestions = [],
}) {
  useEffect(() => {
    if (!server || document.querySelector('script[data-ai-chatbot]')) return undefined;
    const script = document.createElement('script');
    script.src = `${server.replace(/\/$/, '')}/widget.js`;
    script.defer = true;
    script.dataset.aiChatbot = 'true';
    script.dataset.server = server;
    const data = { bot, lang, nudge, title, subtitle, greeting, color, theme, position };
    Object.entries(data).forEach(([k, v]) => v && (script.dataset[k] = v));
    if (suggestions.length) script.dataset.suggestions = suggestions.join('|');
    document.body.appendChild(script);
    return undefined; // the widget lives for the whole page session
  }, [server, bot, lang, nudge, title, subtitle, greeting, color, theme, position, suggestions]);

  return null;
}

/** Control the widget from your own buttons. */
export function useAIChatbot() {
  return {
    open: () => window.AIChatbot?.open(),
    close: () => window.AIChatbot?.close(),
    ask: (q) => window.AIChatbot?.ask(q),
  };
}

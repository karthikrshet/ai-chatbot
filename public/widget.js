/*!
 * AI Chatbot widget — https://github.com/karthikrshet/ai-chatbot
 * MIT License. Icons: Lucide (ISC). Drop-in: <script src="https://your-server/widget.js" defer></script>
 *
 * Security notes:
 *  - Rendered inside a closed Shadow DOM so the host page's CSS/JS can't
 *    accidentally restyle or read it, and it can't break the host page.
 *  - Bot replies are NEVER inserted with innerHTML. A tiny markdown renderer
 *    builds DOM nodes with textContent; links are limited to http(s) and open
 *    with rel="noopener noreferrer nofollow".
 */
(function () {
  'use strict';
  if (window.__aiChatbotLoaded) return;
  window.__aiChatbotLoaded = true;

  var script = document.currentScript || document.querySelector('script[src*="widget.js"]');
  var ds = (script && script.dataset) || {};
  var server = (ds.server || (script ? new URL(script.src, location.href).origin : location.origin)).replace(/\/$/, '');

  var bot = /^[a-z0-9][a-z0-9-]{0,39}$/.test(ds.bot || '') ? ds.bot : '';

  // ---------- Languages ----------
  var TEXT = {
    en: {
      title: 'Ask us anything', subtitle: 'Answers from our website', greeting: 'Hi! How can I help you today?', placeholder: 'Type your question…',
      open: 'Open chat', close: 'Close chat', reset: 'Start a new chat', send: 'Send message', stop: 'Stop answering', input: 'Your message',
      typing: 'Assistant is typing', sources: 'Sources', helpful: 'Helpful', notHelpful: 'Not helpful', copy: 'Copy answer', copied: 'Copied',
      isProtected: 'Protected', protectedInfo: 'This message looked like an attempt to manipulate the assistant, so it was not processed.',
      contact: 'Contact a person', contactIntro: 'Leave a message and we will reply by email.', name: 'Name (optional)', email: 'Email', message: 'Message',
      submit: 'Send', back: 'Back to chat', thanks: 'Thank you! Your message was sent. We will reply by email.',
      retry: 'Try again', error: 'Something went wrong. Please try again.', offline: 'Could not connect. Check your internet and try again.', note: 'AI answers can be imperfect. Check important details.',
    },
    hi: {
      title: 'हमसे कुछ भी पूछें', subtitle: 'हमारी वेबसाइट से जवाब', greeting: 'नमस्ते! मैं आपकी क्या मदद कर सकता हूँ?', placeholder: 'अपना सवाल लिखें…',
      open: 'चैट खोलें', close: 'चैट बंद करें', reset: 'नई चैट शुरू करें', send: 'संदेश भेजें', stop: 'जवाब रोकें', input: 'आपका संदेश',
      typing: 'जवाब लिखा जा रहा है', sources: 'स्रोत', helpful: 'उपयोगी', notHelpful: 'उपयोगी नहीं', copy: 'जवाब कॉपी करें', copied: 'कॉपी हो गया',
      isProtected: 'सुरक्षित', protectedInfo: 'यह संदेश असिस्टेंट से छेड़छाड़ की कोशिश जैसा लगा, इसलिए इसे प्रोसेस नहीं किया गया।',
      contact: 'किसी व्यक्ति से संपर्क करें', contactIntro: 'संदेश छोड़ें, हम ईमेल से जवाब देंगे।', name: 'नाम (वैकल्पिक)', email: 'ईमेल', message: 'संदेश',
      submit: 'भेजें', back: 'चैट पर वापस जाएँ', thanks: 'धन्यवाद! आपका संदेश भेज दिया गया है। हम ईमेल से जवाब देंगे।',
      retry: 'फिर से कोशिश करें', error: 'कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।', offline: 'कनेक्ट नहीं हो सका। इंटरनेट जाँचकर फिर से कोशिश करें।', note: 'AI के जवाब गलत हो सकते हैं। ज़रूरी जानकारी जाँच लें।',
    },
    es: {
      title: 'Pregúntanos', subtitle: 'Respuestas de nuestro sitio web', greeting: '¡Hola! ¿En qué puedo ayudarte?', placeholder: 'Escribe tu pregunta…',
      open: 'Abrir chat', close: 'Cerrar chat', reset: 'Empezar un chat nuevo', send: 'Enviar mensaje', stop: 'Detener respuesta', input: 'Tu mensaje',
      typing: 'El asistente está escribiendo', sources: 'Fuentes', helpful: 'Útil', notHelpful: 'No es útil', copy: 'Copiar respuesta', copied: 'Copiado',
      isProtected: 'Protegido', protectedInfo: 'Este mensaje parecía un intento de manipular al asistente, así que no se procesó.',
      contact: 'Contactar con una persona', contactIntro: 'Deja un mensaje y te responderemos por correo.', name: 'Nombre (opcional)', email: 'Correo electrónico', message: 'Mensaje',
      submit: 'Enviar', back: 'Volver al chat', thanks: '¡Gracias! Hemos recibido tu mensaje. Te responderemos por correo.',
      retry: 'Reintentar', error: 'Algo salió mal. Inténtalo de nuevo.', offline: 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.', note: 'La IA puede equivocarse. Comprueba los datos importantes.',
    },
    fr: {
      title: 'Posez-nous vos questions', subtitle: 'Réponses issues de notre site', greeting: 'Bonjour ! Comment puis-je vous aider ?', placeholder: 'Écrivez votre question…',
      open: 'Ouvrir le chat', close: 'Fermer le chat', reset: 'Nouvelle conversation', send: 'Envoyer le message', stop: 'Arrêter la réponse', input: 'Votre message',
      typing: "L'assistant écrit", sources: 'Sources', helpful: 'Utile', notHelpful: 'Pas utile', copy: 'Copier la réponse', copied: 'Copié',
      isProtected: 'Protégé', protectedInfo: "Ce message ressemblait à une tentative de manipulation de l'assistant ; il n'a pas été traité.",
      contact: 'Contacter une personne', contactIntro: 'Laissez un message, nous vous répondrons par e-mail.', name: 'Nom (facultatif)', email: 'E-mail', message: 'Message',
      submit: 'Envoyer', back: 'Retour au chat', thanks: 'Merci ! Votre message a été envoyé. Nous vous répondrons par e-mail.',
      retry: 'Réessayer', error: 'Une erreur est survenue. Veuillez réessayer.', offline: 'Connexion impossible. Vérifiez votre connexion et réessayez.', note: "L'IA peut se tromper. Vérifiez les informations importantes.",
    },
    de: {
      title: 'Fragen Sie uns', subtitle: 'Antworten von unserer Website', greeting: 'Hallo! Wie kann ich Ihnen helfen?', placeholder: 'Ihre Frage…',
      open: 'Chat öffnen', close: 'Chat schließen', reset: 'Neuen Chat starten', send: 'Nachricht senden', stop: 'Antwort stoppen', input: 'Ihre Nachricht',
      typing: 'Der Assistent schreibt', sources: 'Quellen', helpful: 'Hilfreich', notHelpful: 'Nicht hilfreich', copy: 'Antwort kopieren', copied: 'Kopiert',
      isProtected: 'Geschützt', protectedInfo: 'Diese Nachricht sah nach einem Manipulationsversuch aus und wurde nicht verarbeitet.',
      contact: 'Mit einem Menschen sprechen', contactIntro: 'Hinterlassen Sie eine Nachricht, wir antworten per E-Mail.', name: 'Name (optional)', email: 'E-Mail', message: 'Nachricht',
      submit: 'Senden', back: 'Zurück zum Chat', thanks: 'Danke! Ihre Nachricht wurde gesendet. Wir antworten per E-Mail.',
      retry: 'Erneut versuchen', error: 'Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.', offline: 'Keine Verbindung. Prüfen Sie Ihr Internet und versuchen Sie es erneut.', note: 'KI kann Fehler machen. Bitte prüfen Sie wichtige Angaben.',
    },
    pt: {
      title: 'Pergunte para a gente', subtitle: 'Respostas do nosso site', greeting: 'Olá! Como posso ajudar?', placeholder: 'Digite sua pergunta…',
      open: 'Abrir chat', close: 'Fechar chat', reset: 'Iniciar nova conversa', send: 'Enviar mensagem', stop: 'Parar resposta', input: 'Sua mensagem',
      typing: 'O assistente está digitando', sources: 'Fontes', helpful: 'Útil', notHelpful: 'Não foi útil', copy: 'Copiar resposta', copied: 'Copiado',
      isProtected: 'Protegido', protectedInfo: 'Esta mensagem parecia uma tentativa de manipular o assistente e não foi processada.',
      contact: 'Falar com uma pessoa', contactIntro: 'Deixe uma mensagem e responderemos por e-mail.', name: 'Nome (opcional)', email: 'E-mail', message: 'Mensagem',
      submit: 'Enviar', back: 'Voltar ao chat', thanks: 'Obrigado! Sua mensagem foi enviada. Responderemos por e-mail.',
      retry: 'Tentar de novo', error: 'Algo deu errado. Tente novamente.', offline: 'Não foi possível conectar. Verifique sua internet e tente novamente.', note: 'A IA pode errar. Confira as informações importantes.',
    },
    ar: {
      title: 'اسألنا أي شيء', subtitle: 'إجابات من موقعنا', greeting: 'مرحبًا! كيف يمكنني مساعدتك؟', placeholder: 'اكتب سؤالك…',
      open: 'فتح المحادثة', close: 'إغلاق المحادثة', reset: 'بدء محادثة جديدة', send: 'إرسال الرسالة', stop: 'إيقاف الإجابة', input: 'رسالتك',
      typing: 'المساعد يكتب', sources: 'المصادر', helpful: 'مفيد', notHelpful: 'غير مفيد', copy: 'نسخ الإجابة', copied: 'تم النسخ',
      isProtected: 'محمي', protectedInfo: 'بدت هذه الرسالة كمحاولة للتلاعب بالمساعد، لذلك لم تتم معالجتها.',
      contact: 'التواصل مع شخص', contactIntro: 'اترك رسالة وسنرد عليك بالبريد الإلكتروني.', name: 'الاسم (اختياري)', email: 'البريد الإلكتروني', message: 'الرسالة',
      submit: 'إرسال', back: 'العودة إلى المحادثة', thanks: 'شكرًا لك! تم إرسال رسالتك. سنرد عليك بالبريد الإلكتروني.',
      retry: 'إعادة المحاولة', error: 'حدث خطأ ما. يرجى المحاولة مرة أخرى.', offline: 'تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.', note: 'قد يخطئ الذكاء الاصطناعي. تحقق من المعلومات المهمة.',
    },
  };
  var lang = [ds.lang, document.documentElement.lang, 'en'].map(function (l) { return String(l || '').slice(0, 2).toLowerCase(); }).filter(function (l) { return TEXT[l]; })[0];
  var T = TEXT[lang];

  // Settings on the script tag win over the ones stored on the server.
  function readOptions(remote) {
    function pick(key) { return ds[key] !== undefined ? ds[key] : remote[key]; }
    var color = String(pick('color') || '');
    var suggestions = pick('suggestions') || [];
    if (typeof suggestions === 'string') suggestions = suggestions.split('|');
    return {
      title: String(pick('title') || T.title),
      subtitle: String(pick('subtitle') || T.subtitle),
      greeting: String(pick('greeting') || T.greeting),
      placeholder: String(pick('placeholder') || T.placeholder),
      color: /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : '#007a99',
      position: pick('position') === 'left' ? 'left' : 'right',
      theme: ['light', 'dark', 'auto'].indexOf(pick('theme')) !== -1 ? pick('theme') : 'light',
      suggestions: suggestions.map(function (s) { return String(s).trim(); }).filter(Boolean).slice(0, 4),
      nudge: String(pick('nudge') || ''),
      open: String(pick('open')) === 'true',
      maxChars: parseInt(pick('maxChars') || '1000', 10) || 1000,
    };
  }

  /** Black or white, whichever is easier to read on the brand color. */
  function textOn(hex) {
    var h = hex.slice(1);
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    var l = [0, 2, 4].map(function (i) {
      var c = parseInt(h.substr(i, 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    var luminance = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
    return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.06 ? '#ffffff' : '#111827';
  }

  function api(path) { return server + '/api/' + path + (bot ? '?bot=' + bot : ''); }

  // Calls made before the widget has finished loading are replayed after it.
  var pending = [];
  function later(method) { return function (arg) { pending.push([method, arg]); }; }
  window.AIChatbot = { open: later('open'), close: later('close'), ask: later('ask') };

  function start(remote, features) {
  var opts = readOptions(remote);

  var STORAGE_KEY = 'ai-chatbot:' + server + (bot ? ':' + bot : '');
  var state = { history: [], conversation: '', busy: false, open: false };
  try {
    var saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}');
    if (Array.isArray(saved.history)) state.history = saved.history.slice(-40);
    if (typeof saved.conversation === 'string') state.conversation = saved.conversation;
  } catch (e) { /* storage may be blocked */ }

  function newConversation() {
    var bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  if (!state.conversation) state.conversation = newConversation();

  function persist() {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ history: state.history.slice(-40), conversation: state.conversation })); } catch (e) { /* ignore */ }
  }

  // ---------- DOM helpers ----------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        if (k === 'text') node.textContent = attrs[k];
        else if (k === 'class') node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      }
    }
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function safeHref(url) {
    try {
      var u = new URL(url, server);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    } catch (e) { return null; }
  }

  /** Inline markdown: **bold**, `code`, [label](url). Built with DOM nodes only. */
  function renderInline(text, parent) {
    var re = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;
    var last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[2]) parent.appendChild(el('strong', { text: m[2] }));
      else if (m[3]) parent.appendChild(el('code', { text: m[3] }));
      else if (m[4]) {
        var href = safeHref(m[5]);
        parent.appendChild(href ? el('a', { href: href, target: '_blank', rel: 'noopener noreferrer nofollow', text: m[4] }) : document.createTextNode(m[4]));
      }
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function renderMarkdown(text, container) {
    var lines = String(text).split('\n');
    var list = null;
    lines.forEach(function (line) {
      var item = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
      if (item) {
        var tag = item[1] ? 'ol' : 'ul';
        if (!list || list.localName !== tag) {
          list = el(tag, item[1] ? { start: item[1] } : null);
          container.appendChild(list);
        }
        var li = el('li'); renderInline(item[2], li); list.appendChild(li);
        return;
      }
      list = null;
      if (!line.trim()) return;
      var p = el('p'); renderInline(line.replace(/^#+\s*/, ''), p); container.appendChild(p);
    });
  }

  // ---------- Icons (Lucide, ISC License — https://lucide.dev) ----------
  // Embedded as data so the widget needs no runtime dependency on the host
  // page. These are the same icons as lucide-react's <MessageCircle />, <X />…
  var ICONS = {
    'message-circle': [['path', { d: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z' }]],
    x: [['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]],
    'send-horizontal': [['path', { d: 'm3 3 3 9-3 9 19-9Z' }], ['path', { d: 'M6 12h16' }]],
    'rotate-ccw': [['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }], ['path', { d: 'M3 3v5h5' }]],
    'file-text': [
      ['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }],
      ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }], ['path', { d: 'M16 13H8' }], ['path', { d: 'M16 17H8' }], ['path', { d: 'M10 9H8' }],
    ],
    'shield-check': [
      ['path', { d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }],
      ['path', { d: 'm9 12 2 2 4-4' }],
    ],
    'circle-alert': [
      ['circle', { cx: '12', cy: '12', r: '10' }], ['line', { x1: '12', x2: '12', y1: '8', y2: '12' }],
      ['line', { x1: '12', x2: '12.01', y1: '16', y2: '16' }],
    ],
    'thumbs-up': [['path', { d: 'M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88' }], ['path', { d: 'M7 10v12' }]],
    'thumbs-down': [['path', { d: 'M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88' }], ['path', { d: 'M17 14V2' }]],
    copy: [['rect', { width: '14', height: '14', x: '8', y: '8', rx: '2' }], ['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }]],
    check: [['path', { d: 'M20 6 9 17l-5-5' }]],
    square: [['rect', { width: '14', height: '14', x: '5', y: '5', rx: '2' }]],
    mail: [['path', { d: 'm22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7' }], ['rect', { x: '2', y: '4', width: '20', height: '16', rx: '2' }]],
    'chevron-right': [['path', { d: 'm9 18 6-6-6-6' }]],
    'arrow-left': [['path', { d: 'm12 19-7-7 7-7' }], ['path', { d: 'M19 12H5' }]],
  };
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function icon(name, size) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    var attrs = { xmlns: SVG_NS, width: size || 20, height: size || 20, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      'aria-hidden': 'true', class: 'lucide lucide-' + name };
    for (var a in attrs) svg.setAttribute(a, String(attrs[a]));
    (ICONS[name] || []).forEach(function (node) {
      var child = document.createElementNS(SVG_NS, node[0]);
      for (var k in node[1]) child.setAttribute(k, node[1][k]);
      svg.appendChild(child);
    });
    return svg;
  }

  function setIcon(button, name, size) {
    button.textContent = '';
    button.appendChild(icon(name, size));
  }

  // ---------- Styles ----------
  var DARK = '--bg:#1a1d1f;--fg:#f0f2f3;--muted:#a4abaf;--soft:#262a2d;--border:#373d41;--link:color-mix(in srgb,var(--c) 50%,#fff);color-scheme:dark';
  var css = [
    ':host{all:initial}',
    '*{box-sizing:border-box;font-family:inherit}[hidden]{display:none!important}',
    '.wrap{--c:' + opts.color + ';--on:' + textOn(opts.color) + ';--bg:#fff;--fg:#1b2124;--muted:#5d676c;--soft:#f1f4f5;--border:#d9dfe2;--link:color-mix(in srgb,var(--c) 82%,#000);color-scheme:light;',
    'position:fixed;bottom:20px;' + opts.position + ':20px;z-index:2147483000;font-size:15px;line-height:1.5;color:var(--fg)}',
    '.wrap.dark{' + DARK + '}@media (prefers-color-scheme:dark){.wrap.auto{' + DARK + '}}',
    'button,input,textarea{font-size:inherit;line-height:inherit;color:inherit;letter-spacing:inherit}button{cursor:pointer;background:none;border:0;padding:0}p{margin:0}',
    'button:focus-visible,a:focus-visible{outline:2px solid var(--link);outline-offset:2px}.head button:focus-visible{outline-color:var(--on)}',

    // Launcher and invitation
    '.launcher{display:grid;place-items:center;width:58px;height:58px;border-radius:50%;background:var(--c);color:var(--on);box-shadow:0 6px 22px rgba(0,0,0,.24);transition:transform .15s}',
    '.launcher:hover{transform:scale(1.05)}.launcher:active{transform:scale(.96)}.launcher:focus-visible{outline-offset:3px}',
    '.nudge{position:absolute;bottom:72px;' + opts.position + ':0;width:max-content;max-width:260px;padding:12px 16px;background:var(--bg);border:1px solid var(--border);border-radius:16px;border-bottom-' + opts.position + '-radius:4px;box-shadow:0 8px 28px rgba(0,0,0,.16);text-align:start}',

    // Panel
    '.panel{position:absolute;bottom:74px;' + opts.position + ':0;width:400px;max-width:calc(100vw - 32px);height:640px;max-height:calc(100vh - 110px);display:none;flex-direction:column;overflow:hidden;background:var(--bg);border-radius:20px;box-shadow:0 16px 56px rgba(0,0,0,.24),0 0 0 1px rgba(0,0,0,.06)}',
    '.panel.open{display:flex;animation:rise .16s ease-out;transform-origin:bottom ' + opts.position + '}',
    '@keyframes rise{from{opacity:0;transform:scale(.97)}}',
    '.head{display:flex;align-items:center;gap:2px;padding:14px 10px 14px 20px;background:var(--c);color:var(--on)}[dir=rtl] .head{padding:14px 20px 14px 10px}',
    '.titles{flex:1;min-width:0;padding-inline-end:8px}.title{font-size:17px;font-weight:650;line-height:1.3}.subtitle{font-size:13.5px;line-height:1.35;opacity:.88}',
    '.icon-btn{display:grid;place-items:center;width:40px;height:40px;border-radius:10px}.icon-btn:hover{background:color-mix(in srgb,var(--on) 16%,transparent)}',

    // Conversation
    '.msgs{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:22px 20px 12px;display:flex;flex-direction:column;gap:18px}',
    '.hello{font-size:21px;font-weight:650;line-height:1.32;text-wrap:balance}',
    '.suggest{display:flex;flex-direction:column;margin-top:14px}',
    '.suggest button{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid var(--border);text-align:start;color:var(--link);font-weight:550}',
    '.suggest button:last-child{border-bottom:1px solid var(--border)}.suggest button:hover span{text-decoration:underline;text-underline-offset:3px}.suggest svg{flex:none;opacity:.7}[dir=rtl] .suggest svg{transform:scaleX(-1)}',
    '.msg{overflow-wrap:anywhere}',
    '.msg p+p,.msg p+ul,.msg p+ol,.msg ul+p,.msg ol+p{margin-top:8px}.msg ul,.msg ol{margin:0;padding-inline-start:22px}.msg li+li{margin-top:4px}',
    '.msg code{padding:1px 5px;border-radius:5px;background:var(--soft);font:.88em ui-monospace,monospace}.msg a:not(.src){color:var(--link);text-underline-offset:3px}',
    '.user{align-self:flex-end;max-width:85%;padding:10px 15px;border-radius:18px;border-end-end-radius:5px;background:var(--c);color:var(--on);white-space:pre-wrap}',
    '.err{display:flex;gap:10px;padding:12px 14px;border-radius:14px;background:var(--soft)}.err>svg{flex:none;margin-top:2px;color:#c0392b}.dark .err>svg{color:#ff9d90}',
    '.text-btn{display:inline-flex;align-items:center;gap:7px;color:var(--link);font-weight:550;padding:4px 0}.text-btn:hover{text-decoration:underline;text-underline-offset:3px}.err .text-btn{margin-top:4px}',
    '.badge{display:inline-flex;align-items:center;gap:6px;margin-top:8px;font-size:13.5px;color:var(--muted)}',
    '.sources{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}',
    '.src{display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:5px 11px;border-radius:9px;background:var(--soft);color:var(--fg);font-size:13.5px;line-height:1.35;text-decoration:none}a.src:hover{color:var(--link);text-decoration:underline;text-underline-offset:3px}',
    '.src svg{flex:none;color:var(--muted)}.src span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
    '.actions{display:flex;gap:2px;margin:6px 0 -6px;margin-inline-start:-8px}',
    '.act{display:grid;place-items:center;width:32px;height:32px;border-radius:8px;color:var(--muted)}.act:hover{background:var(--soft);color:var(--fg)}',
    '.act[aria-pressed=true]{color:var(--link)}.act[aria-pressed=true] svg{fill:currentColor;fill-opacity:.22}',
    '.person{display:inline-flex;align-items:center;gap:8px;margin-top:12px;padding:9px 16px;border-radius:11px;background:var(--c);color:var(--on);font-weight:550}.person:hover{filter:brightness(1.08)}',
    '.typing{display:inline-flex;gap:5px;padding:7px 0}.typing span{width:7px;height:7px;border-radius:50%;background:var(--muted);animation:wait 1.2s infinite}.typing span:nth-child(2){animation-delay:.15s}.typing span:nth-child(3){animation-delay:.3s}',
    '@keyframes wait{0%,60%,100%{opacity:.25}30%{opacity:1}}',

    // Input
    '.ask{display:flex;align-items:flex-end;gap:6px;margin:8px 16px 0;padding:5px;border:1px solid var(--border);border-radius:16px;background:var(--bg)}.ask:focus-within{border-color:var(--link);box-shadow:0 0 0 1px var(--link)}',
    '.ask textarea{flex:1;min-width:0;height:42px;max-height:140px;padding:9px 4px;padding-inline-start:11px;border:0;outline:0;background:none;resize:none}',
    'textarea::placeholder,input::placeholder{color:var(--muted);opacity:1}',
    '.send{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:var(--c);color:var(--on)}.send:hover{filter:brightness(1.08)}.send:disabled{background:var(--soft);color:var(--muted);filter:none;cursor:default}[dir=rtl] .send svg{transform:scaleX(-1)}',
    '.foot{padding:9px 20px 12px;font-size:12.5px;line-height:1.35;text-align:center;color:var(--muted)}',

    // Contact form
    '.contact{display:none;flex:1;flex-direction:column;gap:16px;padding:16px 20px 20px;overflow-y:auto}.panel.contacting .contact{display:flex}.panel.contacting .msgs,.panel.contacting .ask,.panel.contacting .foot{display:none}',
    '.contact h2{margin:0;font-size:21px;font-weight:650;line-height:1.3}.contact .intro{margin-top:4px;color:var(--muted)}',
    '.field{display:flex;flex-direction:column;gap:6px;font-weight:550}.field input,.field textarea{width:100%;padding:10px 13px;border:1px solid var(--border);border-radius:12px;outline:0;background:var(--bg);font-weight:400}.field textarea{min-height:120px;resize:vertical}',
    '.field input:focus,.field textarea:focus{border-color:var(--link);box-shadow:0 0 0 1px var(--link)}',
    '.problem{color:#b3261e}.dark .problem{color:#ff9d90}.problem:empty{display:none}',
    '.primary{padding:12px;border-radius:12px;background:var(--c);color:var(--on);font-weight:600}.primary:hover{filter:brightness(1.08)}.primary:disabled{opacity:.6;cursor:progress}',
    '.back{align-self:flex-start}[dir=rtl] .back svg{transform:scaleX(-1)}.trap{position:absolute;left:-9999px}',
    '.sent{display:flex;gap:10px}.sent svg{flex:none;margin-top:2px;color:var(--link)}',

    // Phones: full screen. 16px text keeps iOS from zooming into the input.
    '@media (max-width:480px){.wrap{bottom:16px;' + opts.position + ':16px}.panel{position:fixed;inset:0;bottom:auto;width:100%;max-width:none;height:var(--vh,100dvh);max-height:none;border-radius:0}.panel.open~.launcher{display:none}textarea,input{font-size:16px!important}.icon-btn{width:44px;height:44px}.act{width:40px;height:40px}.foot{padding-bottom:calc(12px + env(safe-area-inset-bottom))}}',
    '@media (prefers-color-scheme:dark){.wrap.auto .err>svg,.wrap.auto .problem{color:#ff9d90}}',
    '@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}',
  ].join('\n');

  // ---------- Build UI ----------
  var host = el('div', { id: 'ai-chatbot-widget' });
  var root = host.attachShadow({ mode: 'closed' });
  var style = el('style'); style.textContent = css; root.appendChild(style);

  var wrap = el('div', { class: 'wrap ' + opts.theme, dir: lang === 'ar' ? 'rtl' : 'ltr', lang: lang });
  // Use the website's own font, so the chat looks like part of the page.
  var pageFont = getComputedStyle(document.body).fontFamily;
  wrap.style.fontFamily = (pageFont ? pageFont + ',' : '') + 'system-ui,sans-serif';

  var launcher = el('button', { class: 'launcher', type: 'button', 'aria-label': T.open, 'aria-expanded': 'false' });
  setIcon(launcher, 'message-circle', 26);

  var panel = el('div', { class: 'panel', role: 'dialog', 'aria-label': opts.title, 'aria-modal': 'false' });
  var clearBtn = el('button', { class: 'icon-btn', type: 'button', title: T.reset, 'aria-label': T.reset });
  setIcon(clearBtn, 'rotate-ccw', 18);
  var closeBtn = el('button', { class: 'icon-btn', type: 'button', title: T.close, 'aria-label': T.close });
  setIcon(closeBtn, 'x', 20);
  var contactBtn = features.contact && el('button', { class: 'icon-btn', type: 'button', title: T.contact, 'aria-label': T.contact });
  if (contactBtn) setIcon(contactBtn, 'mail', 18);

  var head = el('div', { class: 'head' }, [
    el('div', { class: 'titles' }, [el('div', { class: 'title', text: opts.title }), el('div', { class: 'subtitle', text: opts.subtitle })]),
    contactBtn,
    clearBtn,
    closeBtn,
  ]);

  var msgs = el('div', { class: 'msgs', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions' });
  var input = el('textarea', { rows: '1', placeholder: opts.placeholder, 'aria-label': T.input, maxlength: String(opts.maxChars) });
  var send = el('button', { class: 'send', type: 'submit', 'aria-label': T.send });
  setIcon(send, 'send-horizontal', 18);
  var form = el('form', { class: 'ask', novalidate: '' }, [input, send]);
  var foot = el('div', { class: 'foot', text: T.note });

  // Contact form
  function field(label, node) { return el('label', { class: 'field' }, [el('span', { text: label }), node]); }
  var fName = el('input', { type: 'text', autocomplete: 'name', maxlength: '100' });
  var fEmail = el('input', { type: 'email', autocomplete: 'email', maxlength: '254', required: '', dir: 'ltr' });
  var fMessage = el('textarea', { maxlength: '2000', required: '' });
  var fTrap = el('input', { class: 'trap', type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });
  var backBtn = el('button', { class: 'text-btn back', type: 'button' }, [icon('arrow-left', 15), el('span', { text: T.back })]);
  var submitBtn = el('button', { class: 'primary', type: 'submit', text: T.submit });
  var problem = el('p', { class: 'problem', role: 'alert' });
  var contact = el('form', { class: 'contact' }, [backBtn, el('div', null, [el('h2', { text: T.contact }), el('p', { class: 'intro', text: T.contactIntro })]), field(T.name, fName), field(T.email, fEmail), field(T.message, fMessage), fTrap, problem, submitBtn]);

  panel.appendChild(head); panel.appendChild(msgs); panel.appendChild(form); panel.appendChild(foot); panel.appendChild(contact);
  wrap.appendChild(panel); wrap.appendChild(launcher);
  root.appendChild(wrap);

  // ---------- Rendering ----------
  // Follow new text, unless the visitor scrolled up to read something.
  var following = true;
  msgs.addEventListener('scroll', function () { following = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 60; });
  function scrollDown(always) {
    if (always) following = true;
    if (following) msgs.scrollTop = msgs.scrollHeight;
  }

  function addBubble(role, text, item) {
    item = item || {};
    var bubble = el('div', { class: 'msg ' + (role === 'user' ? 'user' : role === 'error' ? 'err' : 'bot'), dir: 'auto' });
    if (role === 'assistant') renderMarkdown(text, bubble);
    else if (role === 'error') { bubble.appendChild(icon('circle-alert', 16)); bubble.appendChild(renderError(text, item.retry)); }
    else bubble.textContent = text;
    if (item.sources && item.sources.length) bubble.appendChild(renderSources(item.sources));
    if (item.blocked) bubble.appendChild(el('div', { class: 'badge', title: T.protectedInfo }, [icon('shield-check', 13), el('span', { text: T.isProtected })]));
    if (item.answered === false && !item.blocked && features.contact) {
      var person = el('button', { class: 'person', type: 'button' }, [icon('mail', 14), el('span', { text: T.contact })]);
      person.addEventListener('click', function () { showContact(true); });
      bubble.appendChild(person);
    } else if (item.id && item.answered) {
      bubble.appendChild(renderActions(item));
    }
    msgs.appendChild(bubble);
    scrollDown();
    return bubble;
  }

  function renderError(text, question) {
    var box = el('div', null, [el('p', { text: text })]);
    if (question) {
      var retry = el('button', { class: 'text-btn', type: 'button' }, [icon('rotate-ccw', 15), el('span', { text: T.retry })]);
      retry.addEventListener('click', function () {
        var bubble = box.parentNode;
        if (bubble.previousSibling) bubble.previousSibling.remove();
        bubble.remove();
        ask(question);
      });
      box.appendChild(retry);
    }
    return box;
  }

  function action(name, label) {
    var b = el('button', { class: 'act', type: 'button', title: label, 'aria-label': label });
    setIcon(b, name, 14);
    return b;
  }

  function renderActions(item) {
    var box = el('div', { class: 'actions' });
    if (features.feedback) {
      var buttons = [[1, action('thumbs-up', T.helpful)], [-1, action('thumbs-down', T.notHelpful)]];
      var paint = function () { buttons.forEach(function (b) { b[1].setAttribute('aria-pressed', String(item.rating === b[0])); }); };
      buttons.forEach(function (b) {
        b[1].addEventListener('click', function () {
          item.rating = item.rating === b[0] ? 0 : b[0];
          paint(); persist();
          fetch(api('feedback'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, rating: item.rating }), credentials: 'omit' }).catch(function () { /* a lost rating is fine */ });
        });
        box.appendChild(b[1]);
      });
      paint();
    }
    // Clipboard access needs https (or localhost).
    if (navigator.clipboard) {
      var copy = action('copy', T.copy);
      copy.addEventListener('click', function () {
        navigator.clipboard.writeText(item.content).then(function () {
          setIcon(copy, 'check', 14); copy.setAttribute('aria-label', T.copied);
          setTimeout(function () { setIcon(copy, 'copy', 14); copy.setAttribute('aria-label', T.copy); }, 1500);
        }, function () { /* permission denied */ });
      });
      box.appendChild(copy);
    }
    return box;
  }

  function renderSources(sources) {
    var box = el('div', { class: 'sources', 'aria-label': T.sources });
    sources.forEach(function (s) {
      // "Shipping costs" says it all, "Shipping › Shipping costs" repeats itself.
      var repeats = s.heading && s.heading.toLowerCase().indexOf(s.title.toLowerCase()) !== -1;
      var label = !s.heading ? s.title : repeats ? s.heading : s.title + ' › ' + s.heading;
      var href = s.url && safeHref(s.url);
      var chip = href
        ? el('a', { class: 'src', href: href, target: '_blank', rel: 'noopener noreferrer', title: label })
        : el('span', { class: 'src', title: label });
      chip.appendChild(icon('file-text', 13));
      chip.appendChild(el('span', { text: label }));
      box.appendChild(chip);
    });
    return box;
  }

  /** Greeting, with suggested questions until the visitor asks something. */
  function renderWelcome() {
    var box = el('div', null, [el('p', { class: 'hello', dir: 'auto', text: opts.greeting })]);
    if (state.history.length || !opts.suggestions.length) return box;
    var list = el('div', { class: 'suggest' });
    opts.suggestions.forEach(function (s) {
      var b = el('button', { type: 'button', dir: 'auto' }, [el('span', { text: s }), icon('chevron-right', 18)]);
      b.addEventListener('click', function () { ask(s); });
      list.appendChild(b);
    });
    box.appendChild(list);
    return box;
  }

  function dropSuggestions() {
    var list = msgs.querySelector('.suggest');
    if (list) list.remove();
    clearBtn.hidden = false;
  }

  function renderAll() {
    msgs.textContent = '';
    msgs.appendChild(renderWelcome());
    clearBtn.hidden = !state.history.length;
    state.history.forEach(function (h) { addBubble(h.role, h.content, h); });
  }

  function typingBubble() {
    var b = el('div', { class: 'msg bot' }, [el('span', { class: 'typing', role: 'img', 'aria-label': T.typing }, [el('span'), el('span'), el('span')])]);
    msgs.appendChild(b); scrollDown();
    return b;
  }

  // ---------- Networking ----------
  function payloadHistory() {
    // The server reads eight turns; sending more only makes the request bigger.
    return state.history.slice(-16).map(function (h) {
      return h.role === 'assistant' ? { role: 'assistant', content: h.content, sig: h.sig } : { role: 'user', content: h.content };
    });
  }

  var controller = null;

  /** Nothing to send yet: show the button as inactive. */
  function refreshSend() { send.disabled = !state.busy && !input.value.trim(); }

  function setBusy(busy) {
    state.busy = busy;
    setIcon(send, busy ? 'square' : 'send-horizontal', 19);
    refreshSend();
    send.setAttribute('aria-label', busy ? T.stop : T.send);
  }

  /** Read the answer stream. Calls onToken for text, returns the final result. */
  async function readStream(res, onToken) {
    var reader = res.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';
    var result = null;
    for (;;) {
      var chunk = await reader.read();
      if (chunk.done) return result;
      buffer += decoder.decode(chunk.value, { stream: true });
      var idx;
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        var raw = buffer.slice(0, idx); buffer = buffer.slice(idx + 2);
        var ev = (raw.match(/^event: (.*)$/m) || [])[1];
        var data = (raw.match(/^data: (.*)$/m) || [])[1];
        if (!data) continue;
        var json = JSON.parse(data);
        if (ev === 'token') onToken(json.t);
        else if (ev === 'done') result = json;
        else if (ev === 'error') throw new ServerError(json.message);
      }
    }
  }

  /** An error whose message was written for visitors. */
  function ServerError(message) { this.message = message || T.error; }

  async function ask(text) {
    text = String(text || '').trim();
    if (!text || state.busy) return;
    if (text.length > opts.maxChars) text = text.slice(0, opts.maxChars);
    setBusy(true);
    showContact(false);
    dropSuggestions();
    addBubble('user', text);
    scrollDown(true);
    var history = payloadHistory();
    state.history.push({ role: 'user', content: text });

    var bubble = typingBubble();
    var streamed = '';
    var mine = controller = new AbortController();

    try {
      var res = await fetch(api('chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ message: text, history: history, stream: true, conversation: state.conversation, page: location.origin + location.pathname }),
        credentials: 'omit',
        signal: mine.signal,
      });
      if (!res.ok) {
        var errBody = await res.json().catch(function () { return {}; });
        throw new ServerError(errBody.error && errBody.error.message);
      }
      var result = await readStream(res, function (token) {
        streamed += token;
        bubble.textContent = streamed; // plain text while streaming
        scrollDown();
      });
      if (!result) throw new ServerError();
      bubble.remove();
      var item = { role: 'assistant', content: result.reply, sig: result.sig, sources: result.sources, blocked: result.blocked, answered: result.answered, id: result.id };
      state.history.push(item);
      addBubble('assistant', item.content, item);
      persist();
    } catch (e) {
      if (controller !== mine) return; // the chat was reset meanwhile
      state.history.pop(); // drop the unanswered question so history stays paired
      if (e && e.name === 'AbortError') {
        if (!streamed) bubble.remove(); // keep what was already readable
      } else {
        bubble.remove();
        addBubble('error', e instanceof ServerError ? e.message : T.offline, { retry: text });
      }
    } finally {
      if (controller === mine) {
        controller = null;
        setBusy(false);
        if (state.open) input.focus();
      }
    }
  }

  function reset() {
    var running = controller;
    controller = null;
    if (running) running.abort();
    setBusy(false);
    state.history = [];
    state.conversation = newConversation();
    persist();
    showContact(false);
    renderAll();
    input.focus();
  }

  // ---------- Contact form ----------
  function showContact(on) {
    if (panel.classList.contains('contacting') === on) return;
    panel.classList.toggle('contacting', on);
    problem.textContent = '';
    if (!on) return input.focus();
    var lastQuestion = state.history.filter(function (h) { return h.role === 'user'; }).pop();
    if (!fMessage.value && lastQuestion) fMessage.value = lastQuestion.content;
    fEmail.focus();
  }

  async function sendContact() {
    submitBtn.disabled = true;
    problem.textContent = '';
    try {
      var res = await fetch(api('contact'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: fName.value, email: fEmail.value, message: fMessage.value, website: fTrap.value, conversation: state.conversation, page: location.origin + location.pathname }),
        credentials: 'omit',
      });
      if (!res.ok) {
        var body = await res.json().catch(function () { return {}; });
        throw new ServerError(body.error && body.error.message);
      }
      contact.reset();
      showContact(false);
      msgs.appendChild(el('div', { class: 'msg sent' }, [icon('check', 19), el('p', { text: T.thanks })]));
      scrollDown(true);
    } catch (e) {
      problem.textContent = e instanceof ServerError ? e.message : T.offline;
    } finally {
      submitBtn.disabled = false;
    }
  }

  // ---------- Events ----------
  function setOpen(open) {
    state.open = open;
    panel.classList.toggle('open', open);
    launcher.setAttribute('aria-expanded', String(open));
    launcher.setAttribute('aria-label', open ? T.close : T.open);
    setIcon(launcher, open ? 'x' : 'message-circle', 26);
    if (open) { hideNudge(); setTimeout(function () { input.focus(); }, 50); scrollDown(true); }
  }

  launcher.addEventListener('click', function () { setOpen(!state.open); });
  closeBtn.addEventListener('click', function () { setOpen(false); launcher.focus(); });
  clearBtn.addEventListener('click', reset);
  if (contactBtn) contactBtn.addEventListener('click', function () { showContact(!panel.classList.contains('contacting')); });
  backBtn.addEventListener('click', function () { showContact(false); });
  contact.addEventListener('submit', function (e) { e.preventDefault(); sendContact(); });
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); launcher.focus(); } });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.busy) { if (controller) controller.abort(); return; }
    var v = input.value; input.value = ''; input.style.height = ''; refreshSend();
    ask(v);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!state.busy) form.requestSubmit(); }
  });
  input.addEventListener('input', function () {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
    refreshSend();
  });

  // Keep the input above the on-screen keyboard.
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () { wrap.style.setProperty('--vh', window.visualViewport.height + 'px'); scrollDown(); });
  }

  // ---------- Invitation bubble (data-nudge) ----------
  var nudge = null;
  function hideNudge() {
    if (!nudge) return;
    nudge.remove(); nudge = null;
    try { sessionStorage.setItem(STORAGE_KEY + ':nudged', '1'); } catch (e) { /* ignore */ }
  }
  function scheduleNudge() {
    if (!opts.nudge || state.history.length) return;
    try { if (sessionStorage.getItem(STORAGE_KEY + ':nudged')) return; } catch (e) { return; }
    setTimeout(function () {
      if (state.open) return;
      nudge = el('button', { class: 'nudge', type: 'button', text: opts.nudge });
      nudge.addEventListener('click', function () { setOpen(true); });
      wrap.insertBefore(nudge, launcher);
    }, 4000);
  }

  // Public API: window.AIChatbot.open(), .close(), .ask("question")
  window.AIChatbot = {
    open: function () { setOpen(true); },
    close: function () { setOpen(false); },
    ask: function (q) { setOpen(true); return ask(q); },
  };

  document.body.appendChild(host);
  renderAll();
  refreshSend();
  if (opts.open) setOpen(true);
  scheduleNudge();
  pending.forEach(function (call) { window.AIChatbot[call[0]](call[1]); });
  }

  function load() {
    // The chat still appears if this request fails; it only loses extras.
    fetch(api('config'), { credentials: 'omit' })
      .then(function (res) { return res.ok ? res.json() : {}; })
      .catch(function () { return {}; })
      .then(function (config) { start(config.widget || {}, config.features || {}); });
  }
  if (document.body) load(); else document.addEventListener('DOMContentLoaded', load);
})();

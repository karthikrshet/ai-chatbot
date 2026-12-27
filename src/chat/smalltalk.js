'use strict';

/**
 * Greetings and thanks have no answer in the content, so without this the bot
 * replies "I couldn't find that" to a friendly "hi". Only whole messages
 * match, so "hi, how much is shipping?" is still treated as a question.
 */
const KINDS = [
  {
    kind: 'greeting',
    words: `hi|hii+|hey|hello|hello there|hi there|hey there|yo|good morning|good afternoon|good evening|greetings|namaste|namaskar|नमस्ते|नमस्कार|
      hola|buenos dias|buenas tardes|bonjour|salut|bonsoir|hallo|guten tag|guten morgen|ola|olá|oi|ciao|مرحبا|السلام عليكم|你好|您好|こんにちは|안녕하세요`,
    reply: (site) => `Hello! I can answer questions about ${site}. What would you like to know?`,
  },
  {
    kind: 'thanks',
    words: `thanks|thank you|thank you so much|thanks a lot|many thanks|thx|ty|cool thanks|ok thanks|okay thanks|great thanks|perfect thanks|dhanyavad|shukriya|धन्यवाद|शुक्रिया|
      gracias|muchas gracias|merci|merci beaucoup|danke|vielen dank|obrigado|obrigada|grazie|شكرا|谢谢|ありがとう|감사합니다`,
    reply: () => "You're welcome! Is there anything else I can help with?",
  },
  {
    kind: 'goodbye',
    words: 'bye|goodbye|bye bye|see you|see ya|good night|adios|adiós|au revoir|tschüss|tchau|अलविदा',
    reply: () => 'Goodbye, and thanks for stopping by!',
  },
].map((k) => ({ ...k, words: new Set(k.words.split('|').map((w) => w.trim())) }));

function smallTalk(message, siteName) {
  const text = message
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const match = KINDS.find((k) => k.words.has(text));
  return match ? match.reply(siteName) : null;
}

module.exports = { smallTalk };

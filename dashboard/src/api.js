const KEY = 'chatbot-admin';

// Kept for this browser tab only, and gone when it closes.
let token = '';
try {
  token = sessionStorage.getItem(KEY) || '';
} catch {
  /* storage blocked */
}

export const hasToken = () => Boolean(token);
export function setToken(value) {
  token = value;
  try {
    if (value) sessionStorage.setItem(KEY, value);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked: signed in until the page reloads */
  }
}

let onSignedOut = () => {};
export const whenSignedOut = (fn) => {
  onSignedOut = fn;
};

/** Which bot the dashboard shows. */
let bot = 'default';
export const currentBot = () => bot;
export const selectBot = (id) => {
  bot = id;
};

export async function request(method, path, body) {
  const url = new URL(`/api/admin${path}`, location.origin);
  url.searchParams.set('bot', bot);
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the chatbot server. Check that it is running, then try again.');
  }
  if (res.status === 401) {
    setToken('');
    onSignedOut();
    throw new Error('That token is not correct. Copy ADMIN_TOKEN from the .env file on your server.');
  }
  if (!res.ok) {
    const problem = await res.json().catch(() => null);
    throw new Error(problem?.error?.message || `The server answered with error ${res.status}.`);
  }
  return res;
}

export const get = async (path) => (await request('GET', path)).json();
export const send = async (method, path, body) => (await request(method, path, body)).json();

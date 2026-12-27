import { useCallback, useEffect, useState } from 'react';
import { BookOpenText, House, Inbox, KeyRound, LogOut, MessageCircleQuestionMark, MessagesSquare, Settings2 } from 'lucide-react';
import { currentBot, get, hasToken, selectBot, setToken, whenSignedOut } from './api.js';
import { number } from './format.js';
import { Field, Form, IconButton, Loaded, ToastProvider, useData } from './ui.jsx';
import Home from './pages/Home.jsx';
import Questions from './pages/Questions.jsx';
import Chats from './pages/Chats.jsx';
import Messages from './pages/Messages.jsx';
import Content from './pages/Content.jsx';
import Setup from './pages/Setup.jsx';

const PAGES = [
  { id: 'home', label: 'Home', icon: House, Page: Home },
  { id: 'questions', label: 'Questions', icon: MessageCircleQuestionMark, Page: Questions },
  { id: 'chats', label: 'Chats', icon: MessagesSquare, Page: Chats },
  { id: 'messages', label: 'Messages', icon: Inbox, Page: Messages },
  { id: 'content', label: 'Content', icon: BookOpenText, Page: Content },
  { id: 'setup', label: 'Setup', icon: Settings2, Page: Setup },
];

/** The address after #/ as [page, detail]. */
function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

function Logo() {
  return <img src="./icon.svg" alt="" width="30" height="30" />;
}

function SignIn({ onDone }) {
  const [value, setValue] = useState('');
  const [problem, setProblem] = useState('');
  async function submit() {
    setToken(value.trim());
    try {
      await get('/overview?days=1');
      onDone();
    } catch (err) {
      setProblem(err.message);
    }
  }
  return (
    <main className="sign-in">
      <Logo />
      <h1>See what your visitors ask, and teach your chatbot to answer.</h1>
      <Form onSubmit={submit}>
        {(busy) => (
          <>
            <Field label="Admin token" hint="You find it as ADMIN_TOKEN in the .env file on your server.">
              {(props) => <input {...props} type="password" autoComplete="current-password" required autoFocus value={value} onChange={(e) => setValue(e.target.value)} />}
            </Field>
            {problem && (
              <p className="problem" role="alert">
                {problem}
              </p>
            )}
            <button className="button primary" disabled={busy}>
              <KeyRound size={17} />
              Sign in
            </button>
          </>
        )}
      </Form>
    </main>
  );
}

function Dashboard({ onSignOut }) {
  const [page, detail] = useRoute();
  const [days, setDays] = useState(30);
  const [bot, setBot] = useState(currentBot());
  const overview = useData(() => get(`/overview?days=${days}`), [days, bot]);
  const active = PAGES.find((p) => p.id === page) || PAGES[0];
  const counts = { questions: overview.data?.waiting, messages: overview.data?.stats.newLeads };

  return (
    <div className="shell">
      <header className="rail">
        <a className="brand" href="#/home">
          <Logo />
          <span>Chatbot</span>
        </a>
        <nav aria-label="Dashboard">
          {PAGES.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#/${id}`} aria-current={id === active.id ? 'page' : undefined}>
              <span className="nav-icon">
                <Icon size={20} strokeWidth={1.75} />
                {counts[id] > 0 && <span className="dot" />}
              </span>
              <span>{label}</span>
              {counts[id] > 0 && <span className="tally">{number(counts[id])}</span>}
            </a>
          ))}
        </nav>
        <div className="rail-end">
          {overview.data?.bots.length > 1 && (
            <select
              aria-label="Chatbot"
              value={bot}
              onChange={(e) => {
                selectBot(e.target.value);
                setBot(e.target.value);
              }}
            >
              {overview.data.bots.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.siteName}
                </option>
              ))}
            </select>
          )}
          <IconButton icon={LogOut} label="Sign out" onClick={onSignOut} />
        </div>
      </header>
      <main key={`${bot}-${active.id}`}>
        <Loaded from={overview}>{(data) => <active.Page overview={data} reload={overview.reload} days={days} setDays={setDays} detail={detail} />}</Loaded>
      </main>
    </div>
  );
}

export default function App() {
  const [signedIn, setSignedIn] = useState(hasToken());
  const signOut = useCallback(() => {
    setToken('');
    setSignedIn(false);
  }, []);
  useEffect(() => whenSignedOut(() => setSignedIn(false)), []);
  return <ToastProvider>{signedIn ? <Dashboard onSignOut={signOut} /> : <SignIn onDone={() => setSignedIn(true)} />}</ToastProvider>;
}

import { Bot, MessageCircleQuestion, Package, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import SiteSageChat, { useSiteSage } from './SiteSageChat.jsx';
import './styles.css';

const SERVER = import.meta.env.VITE_SITESAGE_URL || 'http://localhost:8787';

const QUICK_QUESTIONS = [
  { icon: Truck, label: 'Shipping', q: 'How much is shipping?' },
  { icon: RotateCcw, label: 'Returns', q: 'What is your return policy?' },
  { icon: Package, label: 'Subscriptions', q: 'Can I pause my subscription?' },
];

export default function App() {
  const chat = useSiteSage();

  return (
    <main className="page">
      <header className="hero">
        <span className="pill">
          <ShieldCheck size={16} /> Secure by default
        </span>
        <h1>
          <Bot size={44} strokeWidth={1.75} /> SiteSage in a React app
        </h1>
        <p>
          The widget is loaded by <code>&lt;SiteSageChat /&gt;</code>. These buttons use{' '}
          <code>lucide-react</code> icons and the <code>useSiteSage()</code> hook to talk to it.
        </p>
      </header>

      <section className="grid">
        {QUICK_QUESTIONS.map(({ icon: Icon, label, q }) => (
          <button key={label} className="card" onClick={() => chat.ask(q)}>
            <Icon size={24} />
            <strong>{label}</strong>
            <span>{q}</span>
          </button>
        ))}
      </section>

      <button className="cta" onClick={chat.open}>
        <MessageCircleQuestion size={20} /> Open the assistant
      </button>

      <SiteSageChat
        server={SERVER}
        title="Help Center"
        subtitle="Answers from our docs"
        color="#4f46e5"
        suggestions={['How much is shipping?', 'How do I brew pour over?']}
      />
    </main>
  );
}

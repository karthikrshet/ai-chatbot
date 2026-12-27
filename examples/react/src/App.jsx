import { Mail, MessageCircle, Repeat, Truck, Undo2 } from 'lucide-react';
import AIChatbot, { useAIChatbot } from './AIChatbot.jsx';
import './styles.css';

const SERVER = import.meta.env.VITE_CHATBOT_URL || 'http://localhost:8787';
const SUGGESTIONS = ['How much is shipping?', 'How do I brew pour over?'];

const TOPICS = [
  { icon: Truck, title: 'Shipping', question: 'How much is shipping?' },
  { icon: Undo2, title: 'Returns', question: 'What is your return policy?' },
  { icon: Repeat, title: 'Subscriptions', question: 'Can I pause my subscription?' },
];

export default function App() {
  const chat = useAIChatbot();
  return (
    <main>
      <h1>Help center</h1>
      <p className="lead">
        An example React page. Every row opens the chat through the <code>useAIChatbot()</code> hook, and the icons come from <code>lucide-react</code>.
      </p>

      <ul className="topics">
        {TOPICS.map(({ icon: Icon, title, question }) => (
          <li key={title}>
            <button onClick={() => chat.ask(question)}>
              <Icon size={24} strokeWidth={1.75} />
              <span>
                <strong>{title}</strong>
                {question}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="actions">
        <button className="primary" onClick={chat.open}>
          <MessageCircle size={19} /> Ask something else
        </button>
        <a href="mailto:hello@example.com">
          <Mail size={19} /> Write an email
        </a>
      </div>

      <AIChatbot server={SERVER} title="Help center" subtitle="Answers from our docs" color="#2f5fd0" theme="auto" suggestions={SUGGESTIONS} />
    </main>
  );
}

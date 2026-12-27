import { BookOpenText, ChevronRight, Code, MessageCircle } from 'lucide-react';
import { get } from '../api.js';
import Chart from '../Chart.jsx';
import { count, number, percent } from '../format.js';
import QuestionCard from '../QuestionCard.jsx';
import { Loaded, NeedsText, Segmented, useData } from '../ui.jsx';
import { PERIODS } from './Questions.jsx';

const SHOWN = 3;

function Waiting({ reload, days }) {
  const list = useData(() => get(`/questions?days=${days}`), [days]);
  return (
    <Loaded from={list}>
      {({ questions }) =>
        questions.length === 0 ? (
          <h1 className="headline">Every question has an answer.</h1>
        ) : (
          <>
            <h1 className="headline">{questions.length === 1 ? 'One question needs your answer' : `${number(questions.length)} questions need your answer`}</h1>
            <p className="lead">Write each answer once. Your chatbot uses it from then on.</p>
            <div className="qa-list">
              {questions.slice(0, SHOWN).map((q) => (
                <QuestionCard key={q.question} question={q} onDone={() => { reload(); list.reload(); }} />
              ))}
            </div>
            {questions.length > SHOWN && (
              <a className="more" href="#/questions">
                See all {number(questions.length)} questions
                <ChevronRight size={18} />
              </a>
            )}
          </>
        )
      }
    </Loaded>
  );
}

function FirstSteps() {
  const steps = [
    [BookOpenText, 'Add your content', 'Write pages here, upload files or let the crawler read your website.', '#/content', 'Open content'],
    [MessageCircle, 'Ask it something', 'Check the answers yourself before visitors do.', '#/content', 'Try a question'],
    [Code, 'Put it on your website', 'Choose the look and copy one piece of code.', '#/setup', 'Get the code'],
  ];
  return (
    <>
      <h1 className="headline">Your chatbot is running. Three steps to go live.</h1>
      <ol className="steps">
        {steps.map(([Icon, title, text, href, action]) => (
          <li key={title}>
            <Icon size={22} strokeWidth={1.75} />
            <div>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
            <a className="button" href={href}>
              {action}
            </a>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function Home({ overview, reload, days, setDays }) {
  const s = overview.stats;
  const asked = s.answered + s.unanswered;
  const rated = s.helpful + s.notHelpful;
  const facts = [
    ['Answered', percent(s.answered, asked), `${number(s.answered)} of ${count(asked, 'question', 'questions')}`],
    ['Rated helpful', percent(s.helpful, rated), count(rated, 'rating', 'ratings')],
    ['Typical answer time', s.medianLatencyMs === null ? 'No data' : `${(s.medianLatencyMs / 1000).toFixed(1)} s`, 'from the AI model'],
    ['Attacks refused', number(s.blocked), 'attempts to manipulate the bot'],
  ];
  return (
    <>
      <section>{s.messages === 0 && days >= 30 ? <FirstSteps /> : s.mode === 'full' ? <Waiting reload={reload} days={days} /> : <><h1 className="headline">{count(asked, 'question', 'questions')} in the last {days} days</h1><NeedsText /></>}</section>
      {s.mode !== 'off' && (
        <section className="section">
          <div className="page-head">
            <h2>How it is going</h2>
            <Segmented label="Period" value={days} options={PERIODS} onChange={setDays} />
          </div>
          <dl className="facts">
            {facts.map(([label, value, detail]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={value === 'No data' ? 'none' : ''}>{value}</dd>
                <dd className="detail">{detail}</dd>
              </div>
            ))}
          </dl>
          <Chart daily={s.daily} />
        </section>
      )}
    </>
  );
}

import { CircleCheckBig } from 'lucide-react';
import { get } from '../api.js';
import QuestionCard from '../QuestionCard.jsx';
import { Empty, Loaded, NeedsText, Segmented, useData } from '../ui.jsx';

export const PERIODS = [
  [7, '7 days'],
  [30, '30 days'],
  [90, '90 days'],
];

export default function Questions({ overview, reload, days, setDays }) {
  const list = useData(() => get(`/questions?days=${days}`), [days]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Questions</h1>
          <p className="lead">Your chatbot had no answer to these, or a visitor rated its answer as not helpful.</p>
        </div>
        <Segmented label="Period" value={days} options={PERIODS} onChange={setDays} />
      </div>
      {overview.stats.mode !== 'full' ? (
        <NeedsText />
      ) : (
        <Loaded from={list}>
          {({ questions }) =>
            questions.length ? (
              <div className="qa-list">
                {questions.map((q) => (
                  <QuestionCard key={q.question} question={q} onDone={() => { reload(); list.reload(); }} />
                ))}
              </div>
            ) : (
              <Empty icon={CircleCheckBig} title="Nothing is waiting">
                Every question from the last {days} days has an answer. New ones show up here.
              </Empty>
            )
          }
        </Loaded>
      )}
    </>
  );
}

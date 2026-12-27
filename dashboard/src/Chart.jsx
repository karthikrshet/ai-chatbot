import { useEffect, useRef, useState } from 'react';
import { number, shortDay } from './format.js';

const HEIGHT = 220;
const LEFT = 34;
const BOTTOM = 26;
const TOP = 8;
const GAP = 2;

/** Rounded at the top end only. */
const column = (x, y, w, h, r) => `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Questions per day: answered and unanswered, stacked. */
export default function Chart({ daily }) {
  const [ref, width] = useWidth();
  const [hovered, setHovered] = useState(null);
  const peak = Math.max(...daily.map((d) => d.answered + d.unanswered));
  if (peak === 0) return <p className="muted">No questions in this period.</p>;

  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((s) => peak / s <= 4) || Math.ceil(peak / 4);
  const max = Math.ceil(peak / step) * step;
  const plot = HEIGHT - TOP - BOTTOM;
  const y = (v) => TOP + plot * (1 - v / max);
  const band = Math.max(0, width - LEFT) / daily.length;
  const bar = Math.min(24, Math.max(2, Math.round(band * 0.68)));
  const day = hovered === null ? null : daily[hovered];
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const every = Math.max(1, Math.ceil(daily.length / Math.max(2, Math.floor(width / 110))));

  return (
    <figure className="chart">
      <figcaption>
        <h3>Questions per day</h3>
        <span className="key answered">Answered</span>
        <span className="key asked">No answer</span>
      </figcaption>
      <div className="plot" ref={ref} onPointerLeave={() => setHovered(null)}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="group" aria-label="Questions per day">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={width} y1={y(t)} y2={y(t)} />
                <text x={LEFT - 10} y={y(t)} textAnchor="end" dominantBaseline="middle">
                  {number(t)}
                </text>
              </g>
            ))}
            {daily.map((d, i) => {
              const x = Math.round(LEFT + band * i + (band - bar) / 2);
              const low = (plot * d.answered) / max;
              const high = (plot * d.unanswered) / max;
              const split = d.answered && d.unanswered ? GAP : 0;
              const upper = Math.max(1, high - split);
              return (
                <g key={d.day} className={hovered !== null && hovered !== i ? 'faded' : ''}>
                  {d.answered > 0 && <path className="answered" d={column(x, y(d.answered), bar, low, d.unanswered ? 0 : Math.min(4, bar / 2, low))} />}
                  {d.unanswered > 0 && <path className="asked" d={column(x, y(d.answered + d.unanswered), bar, upper, Math.min(4, bar / 2, upper))} />}
                  <rect
                    className="hit"
                    x={LEFT + band * i}
                    y={TOP}
                    width={band}
                    height={plot}
                    tabIndex={0}
                    role="img"
                    aria-label={`${shortDay(d.day)}: ${number(d.answered)} answered, ${number(d.unanswered)} without an answer`}
                    onPointerEnter={() => setHovered(i)}
                    onFocus={() => setHovered(i)}
                    onBlur={() => setHovered(null)}
                  />
                  {(daily.length - 1 - i) % every === 0 && (
                    <text x={LEFT + band * (i + 0.5)} y={HEIGHT - 6} textAnchor={i === daily.length - 1 && band < 40 ? 'end' : 'middle'}>
                      {shortDay(d.day)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        {day && (
          <div className="tip" style={{ left: Math.min(Math.max(LEFT + band * (hovered + 0.5), 90), width - 90) }}>
            <strong>{shortDay(day.day)}</strong>
            <span className="key answered">{number(day.answered)} answered</span>
            <span className="key asked">{number(day.unanswered)} no answer</span>
          </div>
        )}
      </div>
      <details>
        <summary>Show the numbers</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Answered</th>
                <th scope="col">No answer</th>
                <th scope="col">Refused</th>
              </tr>
            </thead>
            <tbody>
              {daily.toReversed().map((d) => (
                <tr key={d.day}>
                  <th scope="row">{shortDay(d.day)}</th>
                  <td>{number(d.answered)}</td>
                  <td>{number(d.unanswered)}</td>
                  <td>{number(d.blocked)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

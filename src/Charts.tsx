import React, { useState } from 'react';
import type { Overview, Capabilities } from './api';
import { time, title } from './execution';
export function Chart({ overview, cap }: { overview: Overview; cap: Capabilities }) {
  const [hover, setHover] = useState<number>();
  const { counts, series } = overview;
  const max = Math.max(
    4,
    Math.ceil(Math.max(...series.map((p) => Math.max(p.jobs, p.workflows))) / 4) * 4,
  );
  const kinds = (['workflows', 'jobs'] as const).filter((k) => cap.features[k]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  let offset = 0;
  return (
    <section className="charts">
      <article>
        <div className="row head">
          <h2>Execution volume</h2>
          <div className="legend">
            {kinds.map((k) => (
              <span key={k}>
                <i className={k} />
                {title(k)}
              </span>
            ))}
          </div>
        </div>
        <div className="plot" onMouseLeave={() => setHover(undefined)}>
          {[4, 3, 2, 1, 0].map((i) => (
            <div key={i} className="gridline" style={{ top: (4 - i) * 25 + '%' }}>
              <small>{(max * i) / 4}</small>
            </div>
          ))}
          <svg
            viewBox="0 0 690 160"
            preserveAspectRatio="none"
            role="img"
            aria-label="Executions started per interval"
          >
            {kinds.map((k) => {
              const points = series.map((d, i) => [
                (i * 690) / (series.length - 1),
                160 - (d[k] * 160) / max,
              ]);
              const path = points
                .map(([x, y], i) => {
                  if (i === 0) return 'M0 ' + y;
                  const [px, py] = points[i - 1];
                  const m = (x + px) / 2;
                  return 'C' + m + ' ' + py + ' ' + m + ' ' + y + ' ' + x + ' ' + y;
                })
                .join(' ');
              return (
                <g key={k} className={k}>
                  <defs>
                    <linearGradient id={k} x2="0" y2="1">
                      <stop stopColor="currentColor" stopOpacity=".24" />
                      <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
                    </linearGradient>
                  </defs>
                  <path d={path + ' L690 160 H0 Z'} fill={'url(#' + k + ')'} />
                  <path
                    vectorEffect="non-scaling-stroke"
                    d={path}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  />
                </g>
              );
            })}
          </svg>
          {series.map((d, i) => (
            <React.Fragment key={d.start}>
              {(i % 4 === 0 || i === 23) && (
                <small className="xlabel" style={{ left: (i / 23) * 100 + '%' }}>
                  {time(d.start)}
                </small>
              )}
              <button
                className="point"
                aria-label={time(d.start) + ' ' + kinds.map((k) => d[k] + ' ' + k).join(', ')}
                style={{ left: (i / 23) * 100 + '%' }}
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(undefined)}
              />
              {i === hover && (
                <div
                  className="tooltip"
                  style={{ left: 'clamp(0px, ' + (i / 23) * 100 + '%, 100% - 135px)' }}
                >
                  {time(d.start)}
                  {kinds.map((k) => (
                    <div key={k}>
                      {title(k)} <b>{d[k]}</b>
                    </div>
                  ))}
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </article>
      <article>
        <div className="row head">
          <h2>Status breakdown</h2>
        </div>
        <div className="breakdown">
          <div className="ring">
            <svg viewBox="0 0 116 116" aria-hidden>
              <circle cx="58" cy="58" r="50" fill="none" stroke="var(--line)" strokeWidth="11" />
              {Object.entries(counts).map(([s, n]) => {
                const percent = total ? (n / total) * 100 : 0;
                const before = offset;
                offset += percent;
                return (
                  n > 0 && (
                    <circle
                      key={s}
                      className={s}
                      cx="58"
                      cy="58"
                      r="50"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="12"
                      pathLength="100"
                      strokeDasharray={Math.max(percent - 0.5, percent * 0.8) + ' 100'}
                      strokeDashoffset={-before}
                    />
                  )
                );
              })}
            </svg>
            <div>
              <strong>{total.toLocaleString()}</strong>
              <small>Executions</small>
            </div>
          </div>
          <div className="key">
            {Object.entries(counts).map(([s, n]) => (
              <div className="row" key={s}>
                <i className={s} />
                {title(s)}
                <b>{n}</b>
              </div>
            ))}
          </div>
        </div>
      </article>
    </section>
  );
}

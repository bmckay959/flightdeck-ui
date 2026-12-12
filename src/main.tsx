import { Batches } from './Batches';
import { time, title, formatDuration, Badge, statuses } from './execution';
import { Chart } from './Charts';
import { Inspector } from './Inspector';
import { useLoad } from './useLoad';
import { useState, useEffect } from 'react';
import { startPolling } from './polling.mjs';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard,
  Workflow,
  Layers3,
  Boxes,
  CircleAlert,
  RefreshCw,
  Sun,
  Moon,
  Clock3,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Search,
  Menu,
  Database,
} from 'lucide-react';
import { type Run, type Results, type Overview, type Capabilities } from './api';
import './style.css';

const pages = {
  overview: LayoutDashboard,
  workflows: Workflow,
  jobs: Layers3,
  batches: Boxes,
  failures: CircleAlert,
};
type Page = keyof typeof pages;
function App() {
  const [page, setPage] = useState<Page>('overview');
  const [tick, setTick] = useState({ manual: 0, poll: 0 });
  const [seconds, setSeconds] = useState(0);
  useEffect(
    () =>
      startPolling(seconds, () => {
        setTick((t) => ({ ...t, poll: t.poll + 1 }));
      }),
    [seconds],
  );
  const [hours, setHours] = useState(24);
  const [query, search] = useState('');
  const [status, filter] = useState('');
  const [offset, move] = useState(0);
  const [selected, select] = useState<Run>();
  const [open, toggle] = useState(false);
  const [dark, theme] = useState(() => {
    try {
      return localStorage.getItem('theme') === 'dark';
    } catch {
      return false;
    }
  });
  const refresh = () => setTick((t) => ({ ...t, manual: t.manual + 1 }));
  function go(p: Page, s = '') {
    select(undefined);
    setPage(p);
    filter(s);
    search('');
    move(0);
    toggle(false);
  }
  const info = useLoad<Capabilities>('capabilities', tick);
  const cap = info?.value;
  const overview = page === 'overview';
  const batchPage = page === 'batches';
  const ready = cap?.api_version === '1' && (cap.features.jobs || cap.features.workflows);
  const allowedPage =
    page === 'jobs' || page === 'workflows' || batchPage ? cap?.features[page] : true;
  const aggregate = useLoad<Overview>(ready ? 'overview?hours=' + hours : '', tick);
  const params = new URLSearchParams({ hours: String(hours), offset: String(offset) });
  if (page === 'jobs' || page === 'workflows') params.set('kind', page);
  if (status || page === 'failures') params.set('status', page === 'failures' ? 'failed' : status);
  if (query) params.set('q', query);
  const list = useLoad<Results>(
    ready && allowedPage && !batchPage ? 'executions?' + params : '',
    tick,
  );
  const stats = aggregate?.value;
  const result = list?.value;
  const error = info?.error || aggregate?.error || list?.error;
  return (
    <div className={dark ? 'app dark' : 'app'}>
      {open && (
        <button className="scrim" aria-label="Dismiss navigation" onClick={() => toggle(false)} />
      )}
      <aside className={open ? 'open' : ''}>
        <div className="brand">
          <svg width="36" height="36" viewBox="0 0 36 36">
            <path fill="var(--primary)" d="M1 14L35 2 22 35 16 21 29 8 12 19Z" />
            <path fill="var(--dune)" d="M12 19L29 8 16 21 12 29Z" />
          </svg>
          Flightdeck
        </div>
        <div className="eyebrow">Workspace</div>
        <nav>
          {(Object.keys(pages) as Page[]).map((key) => {
            if ((key === 'jobs' || key === 'workflows' || key === 'batches') && !cap?.features[key])
              return null;
            const Icon = pages[key];
            return (
              <button
                key={key}
                aria-current={key === page ? 'page' : undefined}
                onClick={() => go(key)}
              >
                <Icon />
                {title(key)}
                {key === 'failures' && stats && <em>{stats.counts.failed}</em>}
              </button>
            );
          })}
        </nav>
        <div className="driver">
          <Database />
          <div>
            <b>{cap?.driver ?? 'Driver'}</b>
            <small>
              API v{cap?.api_version ?? '1'} {error ? '· Check connection' : ''}
            </small>
          </div>
        </div>
      </aside>
      <main>
        <header className="page-header">
          <div className="title">
            <button className="mobile" aria-label="Open navigation" onClick={() => toggle(true)}>
              <Menu />
            </button>
            <h1>{title(page)}</h1>
          </div>
          <div className="tools">
            {cap?.driver === 'Demo driver' && <small>Demo data</small>}
            <label className="period">
              <Clock3 />
              <span aria-hidden="true">{hours}h</span>
              <select
                aria-label="Time range"
                value={hours}
                onChange={(e) => {
                  select(undefined);
                  setHours(Number(e.target.value));
                  move(0);
                }}
              >
                {[1, 6, 24].map((h) => (
                  <option key={h} value={h}>
                    Last {h} hour{h > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" />
            </label>
            <div className="refresh-control">
              <button title="Refresh now" aria-label="Refresh data" onClick={refresh}>
                <RefreshCw />
              </button>
              <label title="Auto-refresh interval">
                <select
                  aria-label="Auto-refresh interval"
                  value={seconds}
                  onChange={(e) => setSeconds(Number(e.target.value))}
                >
                  <option value={0}>Manual only</option>
                  <option value={3}>Every 3 seconds</option>
                  <option value={15}>Every 15 seconds</option>
                  <option value={60}>Every minute</option>
                  <option value={300}>Every 5 minutes</option>
                </select>
                {seconds > 0 && (
                  <span aria-hidden="true">
                    {seconds < 60 ? seconds + 's' : seconds / 60 + 'm'}
                  </span>
                )}
                <ChevronDown aria-hidden="true" />
              </label>
            </div>
            <button
              title="Toggle theme"
              aria-label="Toggle theme"
              onClick={() => {
                theme(!dark);
                try {
                  localStorage.setItem('theme', dark ? 'light' : 'dark');
                } catch {
                  /* File previews can disable storage. */
                }
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </header>
        <div className="content">
          {error ? (
            <p role="alert">
              {error} <button onClick={refresh}>Try again</button>
            </p>
          ) : !cap ? (
            <p>Connecting…</p>
          ) : !ready ? (
            <p>
              {cap.api_version === '1'
                ? 'This driver has no enabled resources.'
                : 'Unsupported API version.'}
            </p>
          ) : batchPage && cap.features.batches ? (
            <Batches key={hours} hours={hours} tick={tick} cap={cap} refresh={refresh} />
          ) : !allowedPage ? (
            <p>
              This view is unavailable.{' '}
              <button onClick={() => go('overview')}>Open overview</button>
            </p>
          ) : (
            <>
              {overview && stats && (
                <>
                  <div className="cards">
                    {(['running', 'completed', 'failed', 'waiting'] as const).map((s) => {
                      const Icon = statuses[s];
                      return (
                        <button
                          key={s}
                          className={'card ' + s}
                          onClick={() => {
                            filter(status === s ? '' : s);
                            move(0);
                          }}
                          aria-pressed={status === s}
                        >
                          <span>
                            <Icon />
                          </span>
                          <div>
                            {title(s)}
                            <strong>{stats.counts[s].toLocaleString()}</strong>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <Chart overview={stats} cap={cap} />
                </>
              )}

              <article className="table">
                <div className="head row">
                  <h2>
                    {overview
                      ? 'Recent executions'
                      : page === 'failures'
                        ? 'Failed executions'
                        : page === 'jobs'
                          ? 'Job history'
                          : 'Workflow runs'}
                  </h2>
                  <div className="filters">
                    <label>
                      <Search />
                      <input
                        type="search"
                        value={query}
                        placeholder="Search name, ID, queue"
                        aria-label="Search executions"
                        onChange={(e) => {
                          select(undefined);
                          search(e.target.value);
                          move(0);
                        }}
                      />
                    </label>
                    {page !== 'failures' && (
                      <select
                        value={status}
                        aria-label="Filter status"
                        onChange={(e) => {
                          select(undefined);
                          filter(e.target.value);
                          move(0);
                        }}
                      >
                        <option value="">All statuses</option>
                        {['running', 'completed', 'failed', 'waiting'].map((s) => (
                          <option key={s} value={s}>
                            {title(s)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {['Name', 'Status', 'Queue', 'Duration', 'Started', ''].map((s) => (
                          <th key={s}>{s}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result?.items.map((r) => {
                        const Icon = r.kind === 'workflows' ? Workflow : Layers3;
                        return (
                          <tr
                            key={r.kind + r.id}
                            aria-selected={selected?.id === r.id}
                            onClick={(event) => {
                              event.currentTarget
                                .querySelector('button')
                                ?.focus({ preventScroll: true });
                              select(r);
                            }}
                          >
                            <td>
                              <button className="name" aria-haspopup="dialog">
                                <span className={r.kind}>
                                  <Icon />
                                </span>
                                <div>
                                  {r.name}
                                  <small>{r.id}</small>
                                </div>
                              </button>
                            </td>
                            <td>
                              <Badge status={r.status} />
                            </td>
                            <td>{r.queue}</td>
                            <td>{formatDuration(r)}</td>
                            <td title={new Date(r.started_at).toLocaleString()}>
                              {time(r.started_at)}
                            </td>
                            <td>
                              <ChevronRight />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!result ? (
                  <p>Loading executions…</p>
                ) : !result.items.length ? (
                  <p>No matching executions.</p>
                ) : null}
                {result && (
                  <footer>
                    {result.total ? Math.min(offset + 1, result.total) : 0}–
                    {Math.min(result.total, offset + result.items.length)} of {result.total}
                    <button
                      aria-label="Previous page"
                      disabled={!offset}
                      onClick={() => {
                        select(undefined);
                        move(offset - 10);
                      }}
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      aria-label="Next page"
                      disabled={offset + 10 >= result.total}
                      onClick={() => {
                        select(undefined);
                        move(offset + 10);
                      }}
                    >
                      <ChevronRight />
                    </button>
                  </footer>
                )}
              </article>
              {selected && cap.features[selected.kind] && (
                <Inspector
                  run={selected}
                  close={() => select(undefined)}
                  refresh={refresh}
                  cap={cap}
                  tick={tick}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<App />);

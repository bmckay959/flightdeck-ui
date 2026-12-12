import { useState, useRef, useLayoutEffect } from 'react';
import { ChevronRight, X, RefreshCw } from 'lucide-react';
import { type Batch, type Capabilities, type Results, type Run, api, advanceDemo } from './api';
import { useLoad, type Tick } from './useLoad';
import { Badge, time, title } from './execution';
import { Inspector } from './Inspector';

type Props = { tick: Tick; refresh: () => void; cap: Capabilities };
function Progress({ batch: b }: { batch: Batch }) {
  return (
    <div className="batch-progress">
      <div>
        {b.counts.completed} of {b.total} completed
      </div>
      <div aria-hidden="true">
        {Object.entries(b.counts).map(([key, n]) => (
          <span
            key={key}
            className={key}
            style={{ width: (b.total ? (n * 100) / b.total : 0) + '%' }}
          />
        ))}
      </div>
    </div>
  );
}
function Pager({
  offset,
  total,
  move,
}: {
  offset: number;
  total: number;
  move: (i: number) => void;
}) {
  return (
    <footer>
      {total} total
      <button disabled={!offset} onClick={() => move(Math.max(0, offset - 10))}>
        Previous
      </button>
      <button disabled={offset + 10 >= total} onClick={() => move(offset + 10)}>
        Next
      </button>
    </footer>
  );
}
export function Batches({ hours, ...props }: Props & { hours: number }) {
  const [offset, move] = useState(0);
  const [id, open] = useState<string>();
  const state = useLoad<{ items: Batch[]; total: number }>(
    'batches?hours=' + hours + '&offset=' + offset,
    props.tick,
  );
  return (
    <article className="table">
      <h2 className="head">Job batches</h2>
      {state?.error ? (
        <p role="alert">{state.error}</p>
      ) : state?.value ? (
        <>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {['Batch', 'Status', 'Progress', 'Failed', 'Started', ''].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {state.value.items.map((b) => (
                  <tr key={b.id} onClick={() => open(b.id)}>
                    <td>
                      <button className="name" aria-haspopup="dialog">
                        <div>
                          {b.name}
                          <small>{b.id}</small>
                        </div>
                      </button>
                    </td>
                    <td>
                      <Badge status={b.status} />
                    </td>
                    <td>
                      <Progress batch={b} />
                    </td>
                    <td>{b.counts.failed}</td>
                    <td>{time(b.started_at)}</td>
                    <td>
                      <ChevronRight />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!state.value.items.length && <p>No batches in this window.</p>}
          <Pager total={state.value.total} offset={offset} move={move} />
        </>
      ) : (
        <p>Loading batches…</p>
      )}
      {id && <BatchDrawer {...props} id={id} close={() => open(undefined)} />}
    </article>
  );
}
export function BatchDrawer({
  id,
  close,
  cap,
  tick,
  refresh,
}: Props & { id: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const [job, select] = useState<Run>();
  const [offset, move] = useState(0);
  const [filter, setFilter] = useState('');
  const [ask, confirm] = useState<Batch>();
  const [busy, setBusy] = useState(false);
  const [notice, tell] = useState('');
  const path = 'batches/' + encodeURIComponent(id);
  const state = useLoad<Batch & { jobs: Results }>(
    path + '?offset=' + offset + (filter ? '&status=' + filter : ''),
    tick,
  );
  const batch = state?.value;
  async function retry() {
    if (!ask || busy) return;
    setBusy(true);
    try {
      await api(path + '/retry', ask.revision);
      tell('Failed jobs requeued.');
      setFilter('');
      move(0);
    } catch (e) {
      tell((e as Error).message);
    } finally {
      confirm(undefined);
      setBusy(false);
      refresh();
    }
  }
  return (
    <dialog
      className="wide"
      aria-label="Job batch"
      ref={ref}
      onCancel={(event) => {
        event.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="workflow-panel">
        <div className="drawer-heading">
          <span className="eyebrow">Job batch · {id}</span>
          <button aria-label="Close batch" onClick={close}>
            <X />
          </button>
        </div>
        {state?.error ? (
          <p role="alert">{state.error}</p>
        ) : batch ? (
          <>
            <div className="run-head">
              <div className="row">
                <h2>{batch.name}</h2>
                <Badge status={batch.status} />
              </div>
              <Progress batch={batch} />
            </div>
            <div className="scroll">
              <div className="batch-filters">
                {['', ...Object.keys(batch.counts)].map((s) => (
                  <button
                    key={s}
                    aria-pressed={filter === s}
                    onClick={() => {
                      move(0);
                      setFilter(s);
                    }}
                  >
                    {s ? title(s) + ' ' + batch.counts[s as Run['status']] : 'All ' + batch.total}
                  </button>
                ))}
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Status</th>
                    <th>Queue</th>
                    <th>Started</th>
                  </tr>
                </thead>
                <tbody>
                  {batch.jobs.items.map((r) => (
                    <tr key={r.id} onClick={() => select(r)}>
                      <td>
                        <button className="name">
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
                      <td>{time(r.started_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!batch.jobs.items.length && <p className="empty">No jobs match this filter.</p>}
              <Pager offset={offset} total={batch.jobs.total} move={move} />
            </div>
          </>
        ) : (
          <p className="empty">Loading jobs…</p>
        )}
        <div className="drawer-footer">
          {notice && <span role="status">{notice}</span>}
          <div className="actions">
            {ask ? (
              <>
                <h3>
                  Retry {ask.counts.failed} failed {ask.counts.failed === 1 ? 'job' : 'jobs'} in
                  this batch?
                </h3>
                <p>Includes failures on every page. Completed and active jobs stay untouched.</p>
                <button disabled={busy} onClick={() => confirm(undefined)}>
                  Cancel
                </button>{' '}
                <button className="primary" disabled={busy} onClick={retry}>
                  Confirm retry
                </button>
              </>
            ) : (
              <>
                <button onClick={refresh}>
                  <RefreshCw />
                  Refresh
                </button>{' '}
                {batch?.retryable && batch.counts.failed > 0 && cap.features.batch_retry && (
                  <button
                    className="primary"
                    onClick={() => {
                      confirm(batch);
                      tell('');
                    }}
                  >
                    Retry failed jobs
                  </button>
                )}
                {advanceDemo && batch?.counts.running ? (
                  <button
                    className="primary"
                    onClick={async () => {
                      await advanceDemo?.(id, batch.revision);
                      tell('');
                      refresh();
                    }}
                  >
                    Advance demo
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>
      {job && (
        <Inspector
          run={job}
          close={() => select(undefined)}
          cap={cap}
          tick={tick}
          refresh={refresh}
        />
      )}
    </dialog>
  );
}

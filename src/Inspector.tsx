import { BatchDrawer } from './Batches';
import { WorkflowRun } from './WorkflowRun';
import { useState, useLayoutEffect, useRef } from 'react';
import { RefreshCw, X, RotateCcw } from 'lucide-react';
import { api, advanceDemo, type Run, type Detail, type Capabilities } from './api';
import { title, formatDuration, Badge, statuses } from './execution';
import { useLoad, type Tick } from './useLoad';
export function Inspector({
  run,
  close,
  cap,
  tick,
  refresh,
}: {
  run: Run;
  close: () => void;
  cap: Capabilities;
  tick: Tick;
  refresh: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const path = run.kind + '/' + encodeURIComponent(run.id);
  const state = useLoad<Detail>(path, tick);
  const [ask, confirm] = useState<{ revision: number; step?: { id: string; name: string } }>();
  const [batch, openBatch] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const data = state?.value;
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function retry() {
    if (busy || ask === undefined) return;
    setBusy(true);
    try {
      const target = ask.step ? path + '/steps/' + encodeURIComponent(ask.step.id) : path;
      await api(target + '/retry', ask.revision);
      setNotice(ask.step ? 'Retry accepted for ' + ask.step.name + '.' : 'Retry accepted.');
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
      confirm(undefined);
      refresh();
    }
  }
  const actions = (
    <>
      {notice && <p role="status">{notice}</p>}
      <div className="actions">
        {ask !== undefined ? (
          <>
            <h3>Retry {ask.step?.name ?? run.name}?</h3>
            <p>
              {ask.step
                ? 'Only this step will run again. Completed branches keep their results.'
                : run.kind === 'jobs'
                  ? 'This will requeue this job.'
                  : 'This will continue the workflow from its failed step.'}{' '}
              Previous attempts stay in the history.
            </p>
            <button disabled={busy} onClick={() => confirm(undefined)}>
              Cancel
            </button>{' '}
            <button className="primary" onClick={retry} disabled={busy}>
              {busy ? 'Retrying…' : 'Confirm retry'}
            </button>
          </>
        ) : (
          <>
            <button onClick={refresh}>
              <RefreshCw />
              Refresh
            </button>{' '}
            {advanceDemo && data?.kind === 'workflows' && data.status === 'running' && (
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await advanceDemo?.(data.id, data.revision);
                    setNotice('');
                    refresh();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Advance demo
              </button>
            )}
            {data?.retryable &&
              data.status === 'failed' &&
              cap.features[run.kind === 'jobs' ? 'job_retry' : 'workflow_retry'] && (
                <button
                  className="primary"
                  onClick={() => {
                    setNotice('');
                    confirm({ revision: data.revision });
                  }}
                >
                  <RotateCcw />
                  Retry {run.kind === 'jobs' ? 'job' : 'workflow'}
                </button>
              )}
          </>
        )}
      </div>
    </>
  );
  const isWorkflow = run.kind === 'workflows';
  return (
    <dialog
      aria-label={isWorkflow ? 'Workflow details' : 'Job details'}
      className={isWorkflow ? 'wide' : undefined}
      ref={ref}
      onCancel={(event) => {
        event.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      {isWorkflow ? (
        <section className="workflow-panel">
          <div className="drawer-heading">
            <span className="eyebrow">Workflow details</span>
            <button aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
          <div className="run-head">
            <div>
              <div className="row">
                <h2>{run.name.replace(/([a-z])([A-Z])/g, '$1 $2')}</h2>
                {data && <Badge status={data.status} />}
              </div>
              <div className="run-meta">
                <code>{run.id}</code>
                <span>{run.queue} queue</span>
                <span>Started {new Date(run.started_at).toLocaleString()}</span>
                {data?.duration_ms != null && <span>{formatDuration(data)}</span>}
              </div>
            </div>
          </div>
          {state?.error ? (
            <p role="alert">{state.error}</p>
          ) : data ? (
            <WorkflowRun
              openBatch={cap.features.batches ? openBatch : undefined}
              key={run.id}
              data={data}
              retryStep={
                cap.features.step_retry && !ask && !busy
                  ? (id, name) => {
                      setNotice('');
                      confirm({ revision: data.revision, step: { id, name } });
                    }
                  : undefined
              }
            />
          ) : (
            <p className="empty">Loading workflow…</p>
          )}
          <div className="drawer-footer">{actions}</div>
        </section>
      ) : (
        <section className="drawer">
          <div className="row head">
            <span className="eyebrow">Job details</span>
            <button aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
          <h2>{run.name}</h2>
          <code>{run.id}</code>
          {state?.error && <p role="alert">{state.error}</p>}
          {data && (
            <>
              <dl>
                {[
                  ['Status', <Badge status={data.status} />],
                  ['Queue', data.queue],
                  ['Started', new Date(data.started_at).toLocaleString()],
                  ['Duration', formatDuration(data)],
                ].map(([label, value]) => (
                  <div key={String(label)}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <h3>Attempt history</h3>
              {data.steps.map((step, i) => {
                const Icon = statuses[step.status];
                return (
                  <div className="step" key={i}>
                    <Icon className={step.status} />
                    <div>
                      <b>{step.name}</b>
                      <small>
                        {title(step.status)} · {step.attempts.length}{' '}
                        {step.attempts.length === 1 ? 'attempt' : 'attempts'}
                      </small>
                      {step.attempts.length > 0 && (
                        <details open={step.status === 'failed'}>
                          <summary>Attempt details</summary>
                          {step.attempts.map((a, j) => (
                            <p key={j}>
                              #{j + 1} · {title(a.status)} {a.message}
                            </p>
                          ))}
                        </details>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
          {actions}
        </section>
      )}
      {batch && (
        <BatchDrawer
          id={batch}
          close={() => openBatch(undefined)}
          cap={cap}
          tick={tick}
          refresh={refresh}
        />
      )}
    </dialog>
  );
}

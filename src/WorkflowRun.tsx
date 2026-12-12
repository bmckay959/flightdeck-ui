import { useState, useRef, useEffect } from 'react';
import { ArrowRight, Check, Clock3 } from 'lucide-react';
import { Badge, statuses } from './execution';
import type { Detail } from './api';

const label = {
  completed: 'Completed',
  running: 'Current step',
  failed: 'Stopped here',
  waiting: 'Waiting here',
  pending: 'Upcoming',
};

export function WorkflowRun({ data }: { data: Detail }) {
  const { steps } = data;
  const [inspected, inspect] = useState<number>();
  const active = steps.findIndex((step) => ['running', 'failed', 'waiting'].includes(step.status));
  const focus = active >= 0 ? active : data.status === 'completed' ? steps.length - 1 : 0;
  const index = inspected ?? focus;
  const selected = steps[index];
  const finished = steps.filter((step) => step.status === 'completed').length;
  const next = steps.slice(index + 1).find((step) => step.status === 'pending');
  const rail = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = rail.current;
    const item = list?.children[index] as HTMLElement | undefined;
    if (!list || !item) return;
    if (list.scrollWidth > list.clientWidth) {
      list.scrollLeft = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
    }
    if (list.scrollHeight > list.clientHeight) {
      list.scrollTop = item.offsetTop - (list.clientHeight - item.offsetHeight) / 2;
    }
  }, [index]);
  if (!selected) return <p className="empty">No steps have been reported for this run.</p>;
  const Icon = statuses[selected.status];
  return (
    <div className="journey">
      <div className="rail">
        <div className="row">
          <h3>Run progress</h3>
          <small>
            {finished} of {steps.length} complete
          </small>
        </div>
        <ol ref={rail} aria-label="Workflow steps">
          {steps.map((step, i) => {
            const StepIcon = step.status === 'completed' ? Check : statuses[step.status];
            return (
              <li key={i} className={step.status}>
                <button
                  aria-pressed={i === index}
                  aria-current={active === i ? 'step' : undefined}
                  onClick={() => inspect(i)}
                >
                  <span className="marker">{step.status === 'pending' ? i + 1 : <StepIcon />}</span>
                  <span>
                    <b>{step.name}</b>
                    <small>{label[step.status]}</small>
                  </span>
                  {i === index && <ArrowRight />}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <section key={index} className="step-info" aria-label="Step details" aria-live="polite">
        <div className="row">
          <span className="eyebrow">
            Step {index + 1} of {steps.length}
          </span>
          {active >= 0 && active !== index && (
            <button className="jump" onClick={() => inspect(undefined)}>
              Back to {steps[active].status === 'failed' ? 'failed' : 'current'} step
            </button>
          )}
        </div>
        <h2>{selected.name}</h2>
        {selected.description && <p className="description">{selected.description}</p>}
        <p className={'explain ' + selected.status}>
          <Icon />
          {selected.status === 'pending'
            ? 'Planned step. It hasn’t started yet.'
            : selected.status === 'waiting'
              ? 'Waiting to continue.'
              : selected.status === 'running'
                ? 'This step is in progress.'
                : selected.status === 'failed'
                  ? 'The workflow stopped at this step.'
                  : 'This step finished successfully.'}
        </p>
        {selected.attempts.length > 0 && (
          <div className="attempts">
            <h3>Attempts</h3>
            {[...selected.attempts].reverse().map((attempt, j) => (
              <div key={j}>
                <div className="row">
                  <span>Attempt {selected.attempts.length - j}</span>
                  <Badge status={attempt.status} />
                </div>
                {attempt.message && <p>{attempt.message}</p>}
              </div>
            ))}
          </div>
        )}
        {selected.status === 'pending' && index > 0 && (
          <button className="jump" onClick={() => inspect(index - 1)}>
            View previous step
          </button>
        )}
        {next && index === active && (
          <button className="upnext" onClick={() => inspect(steps.indexOf(next))}>
            <Clock3 />
            <span>Up next</span>
            <b>{next.name}</b>
            <ArrowRight />
          </button>
        )}
      </section>
    </div>
  );
}

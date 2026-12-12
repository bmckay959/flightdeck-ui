import { WorkflowGraph } from './WorkflowGraph';
import { dependencies } from './dependencies.mjs';
import { useState, useRef, useEffect } from 'react';
import { ArrowRight, Check, GitFork, ListOrdered } from 'lucide-react';
import { Badge, statuses } from './execution';
import type { Detail } from './api';

const label = {
  completed: 'Completed',
  running: 'Running',
  failed: 'Stopped here',
  waiting: 'Waiting here',
  pending: 'Upcoming',
};

export function WorkflowRun({ data }: { data: Detail }) {
  const { steps } = data;
  const graph = dependencies(steps);
  const [view, setView] = useState<'graph' | 'timeline'>(graph?.parallel ? 'graph' : 'timeline');
  const diagram = graph && view === 'graph';
  const [choice, setChoice] = useState<{ index: number; revision: number }>();
  function inspect(i: number) {
    setChoice({ index: i, revision: data.revision });
  }
  const active = steps.findIndex(
    (step) => step.status === data.status && step.status !== 'completed',
  );
  const focus = active >= 0 ? active : data.status === 'completed' ? steps.length - 1 : 0;
  const index = choice?.revision === data.revision && steps[choice.index] ? choice.index : focus;
  const selected = steps[index];
  const finished = steps.filter((step) => step.status === 'completed').length;
  const parents = graph?.parents[index] ?? [];
  const children = graph?.children[index] ?? [];
  const remaining = parents.filter((i) => steps[i].status !== 'completed');
  const running = steps.filter((s) => s.status === 'running').length;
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
  }, [index, diagram]);
  if (!selected) return <p className="empty">No steps have been reported for this run.</p>;
  const Icon = statuses[selected.status];
  return (
    <div className="execution-view">
      <div className="view-bar">
        <div className="view-switch" role="group" aria-label="Workflow view">
          <button aria-pressed={!diagram} onClick={() => setView('timeline')}>
            <ListOrdered />
            Timeline
          </button>
          <button
            disabled={!graph}
            title={!graph ? 'Driver did not supply valid dependencies' : undefined}
            aria-pressed={!!diagram}
            onClick={() => setView('graph')}
          >
            <GitFork />
            Graph
          </button>
        </div>
        <small>
          {finished} of {steps.length} complete
          {running > 1 ? ' · ' + running + ' running in parallel' : ''}
        </small>
      </div>
      <div className={'journey' + (diagram ? ' diagram' : '')}>
        {diagram ? (
          <WorkflowGraph steps={steps} graph={graph} index={index} inspect={inspect} />
        ) : (
          <div className="rail">
            <ol ref={rail} aria-label="Workflow steps">
              {steps.map((step, i) => {
                const StepIcon = step.status === 'completed' ? Check : statuses[step.status];
                return (
                  <li
                    key={i}
                    className={
                      step.status + (graph && !graph.children[i].includes(i + 1) ? ' unlinked' : '')
                    }
                  >
                    <button
                      aria-pressed={i === index}
                      aria-current={active === i ? 'step' : undefined}
                      onClick={() => inspect(i)}
                    >
                      <span className="marker">
                        {step.status === 'pending' ? i + 1 : <StepIcon />}
                      </span>
                      <span>
                        <b>{step.name}</b>
                        <small>
                          {label[step.status]}
                          {graph && graph.parents[i].length > 1
                            ? ' · Join'
                            : graph && graph.parents[i].some((p) => graph.children[p].length > 1)
                              ? ' · Parallel branch'
                              : ''}
                        </small>
                      </span>
                      {i === index && <ArrowRight />}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        <section key={index} className="step-info" aria-label="Step details" aria-live="polite">
          <div className="row">
            <span className="eyebrow">
              Step {index + 1} of {steps.length}
            </span>
            {active >= 0 && active !== index && (
              <button className="jump" onClick={() => setChoice(undefined)}>
                Back to {steps[active].status === 'failed' ? 'failed' : 'active'} step
              </button>
            )}
          </div>
          <h2>{selected.name}</h2>
          {selected.description && <p className="description">{selected.description}</p>}
          <p className={'explain ' + selected.status}>
            <Icon />
            {selected.status === 'pending'
              ? remaining.length
                ? 'Waiting for ' + remaining.length + ' of ' + parents.length + ' prerequisites.'
                : 'Planned step. It hasn’t started yet.'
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
          {graph &&
            [parents, children].map(
              (links, direction) =>
                links.length > 0 && (
                  <div className="connections" key={direction}>
                    <h3>
                      {direction === 0
                        ? links.length > 1
                          ? 'Requires all branches'
                          : 'Requires'
                        : links.length > 1
                          ? 'Splits into'
                          : 'Leads to'}
                    </h3>
                    {links.map((id) => {
                      const linked = steps[id];
                      const LinkIcon = statuses[linked.status];
                      return (
                        <button key={id} onClick={() => inspect(id)}>
                          <LinkIcon className={linked.status} />
                          <span>{linked.name}</span>
                          <small>{label[linked.status]}</small>
                          <ArrowRight />
                        </button>
                      );
                    })}
                  </div>
                ),
            )}
        </section>
      </div>
    </div>
  );
}

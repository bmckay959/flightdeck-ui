import { useRef, useLayoutEffect, useState } from 'react';
import type { Detail } from './api';
import { statuses, title } from './execution';
import type { dependencies } from './dependencies.mjs';

type Graph = NonNullable<ReturnType<typeof dependencies>>;
const width = 154,
  height = 78,
  column = 210,
  row = 105,
  inset = 16;
export function WorkflowGraph({
  steps,
  graph,
  index,
  inspect,
}: {
  steps: Detail['steps'];
  graph: Graph;
  index: number;
  inspect: (index: number) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const canvasWidth = (graph.levels.length - 1) * column + width + inset * 2;
  const rows = Math.max(...graph.levels.map((level) => level.length));
  const canvasHeight = (rows - 1) * row + height + inset * 2 + 14;
  const [fit, setFit] = useState(false);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    function resize() {
      if (!el) return;
      setScale(
        fit
          ? Math.min(1, el.clientWidth / canvasWidth, el.clientHeight / canvasHeight)
          : el.clientWidth < 490
            ? 0.78
            : 1,
      );
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit, canvasWidth, canvasHeight]);
  const positions: { x: number; y: number }[] = [];
  graph.levels.forEach((level, c) =>
    level.forEach((id, r) => {
      positions[id] = {
        x: inset + c * column,
        y: inset + 14 + ((rows - level.length) / 2 + r) * row,
      };
    }),
  );
  const { x, y } = positions[index];
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    el.scrollLeft = scale * (x + width / 2) - el.clientWidth / 2;
    el.scrollTop = scale * (y + height / 2) - el.clientHeight / 2;
  }, [x, y, scale]);
  return (
    <div className="map-frame">
      <div
        className="graph-viewport"
        ref={viewport}
        role="group"
        aria-label="Workflow dependencies"
      >
        <div
          className="graph-canvas"
          style={{ width: canvasWidth, height: canvasHeight, zoom: scale }}
        >
          <svg width={canvasWidth} height={canvasHeight} aria-hidden="true">
            {graph.parents.map((parents, to) =>
              parents.map((from) => {
                const start = positions[from],
                  end = positions[to];
                const sx = start.x + width,
                  sy = start.y + height / 2;
                const ex = end.x,
                  ey = end.y + height / 2;
                // Keep a branch in its own lane when a sibling takes an extra step.
                // Detour around the graph only if an intermediate node blocks it.
                const long = end.x - start.x > column;
                const blocked =
                  long &&
                  positions.some(
                    (p) => p.x > start.x && p.x < end.x && sy >= p.y - 8 && sy <= p.y + height + 8,
                  );
                const lane = sy > canvasHeight / 2 ? canvasHeight - 8 : 12;
                const bend = ex - column + width;
                const path = blocked
                  ? `M${sx} ${sy} h18 V${lane} H${ex - 18} V${ey} H${ex - 5}`
                  : `M${sx} ${sy} H${bend} C${bend + 32} ${sy} ${ex - 32} ${ey} ${ex - 5} ${ey}`;
                const done = steps[from].status === 'completed';
                return (
                  <g key={from + '-' + to} className={steps[from].status}>
                    <path
                      d={path}
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      fill="none"
                      strokeDasharray={done ? 'none' : '5 4'}
                    />
                    <path d={`M${ex - 8} ${ey - 4} l7 4 -7 4z`} fill="currentColor" />
                  </g>
                );
              }),
            )}
          </svg>
          {steps.map((step, i) => {
            const Icon = statuses[step.status];
            const parents = graph.parents[i];
            const joined = parents.filter((j) => steps[j].status === 'completed').length;
            return (
              <button
                key={step.id}
                style={{ left: positions[i].x, top: positions[i].y, width, height }}
                title={step.name}
                className={'node ' + step.status}
                aria-pressed={index === i}
                onClick={() => inspect(i)}
              >
                <b>{step.name}</b>
                <span>
                  <Icon />
                  {step.status === 'pending' && parents.length > 1
                    ? `Join · ${joined}/${parents.length} ready`
                    : title(step.status)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <button className="fit-map" aria-pressed={fit} onClick={() => setFit(!fit)}>
        {fit ? 'Actual size' : 'Fit graph'}
      </button>
    </div>
  );
}

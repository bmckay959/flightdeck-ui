import { useRef, useLayoutEffect, useState } from 'react';
import type { Detail } from './api';
import { statuses, title } from './execution';
import { type dependencies, graphLayout } from './dependencies.mjs';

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
  const { rows, positions: slots, edges } = graphLayout(graph);
  const canvasHeight = (rows - 1) * row + height + inset * 2 + 14;
  const [fit, setFit] = useState(false);
  const [custom, changeZoom] = useState<number>();
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    function resize() {
      if (!el) return;
      setScale(
        fit
          ? Math.min(1, el.clientWidth / canvasWidth, el.clientHeight / canvasHeight)
          : (custom ?? (el.clientWidth < 490 ? 0.78 : 1)),
      );
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit, custom, canvasWidth, canvasHeight]);
  const positions = slots.map((slot) => ({
    x: inset + slot.col * column,
    y: inset + 14 + slot.row * row,
  }));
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
            {edges.map(({ from, to, via }) => {
              const start = positions[from];
              const ex = positions[to].x,
                ey = positions[to].y + height / 2;
              let sx = start.x + width,
                sy = start.y + height / 2;
              let path = `M${sx} ${sy}`;
              for (const slot of [...via, to]) {
                const target = positions[slot];
                const y = target.y + height / 2;
                const end = target.x - (slot === to ? 5 : 0);
                path += ` C${sx + 30} ${sy} ${end - 30} ${y} ${end} ${y}`;
                if (slot !== to) {
                  sx = target.x + width;
                  sy = y;
                  path += ` H${sx}`;
                }
              }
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
            })}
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
      <div className="graph-tools">
        <button
          disabled={scale <= 0.25}
          onClick={() => {
            setFit(false);
            changeZoom(Math.max(0.25, scale - 0.15));
          }}
          aria-label="Zoom out"
        >
          −
        </button>
        <output>{Math.round(scale * 100)}%</output>
        <button
          disabled={scale >= 1.5}
          onClick={() => {
            setFit(false);
            changeZoom(Math.min(1.5, scale + 0.15));
          }}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          className="fit-map"
          aria-pressed={fit}
          onClick={() => {
            changeZoom(undefined);
            setFit(!fit);
          }}
        >
          {fit ? 'Actual size' : 'Fit graph'}
        </button>
      </div>
    </div>
  );
}

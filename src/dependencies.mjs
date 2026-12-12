// Step names are display text. Only explicit, unambiguous IDs define edges.
/** @param {{id?: string, depends_on?: string[]}[]} steps */
export function dependencies(steps) {
  if (!steps.length) return null;
  const ids = new Map();
  for (const [i, step] of steps.entries()) {
    if (typeof step.id !== 'string' || !step.id || ids.has(step.id)) return null;
    ids.set(step.id, i);
  }
  /** @type {number[][]} */
  const parents = [];
  /** @type {number[][]} */
  const children = steps.map(() => []);
  for (const [i, step] of steps.entries()) {
    const deps = step.depends_on;
    if (!Array.isArray(deps) || new Set(deps).size !== deps.length) return null;
    if (deps.some((id) => !ids.has(id))) return null;
    parents[i] = deps.map((id) => ids.get(id));
    for (const from of parents[i]) children[from].push(i);
  }
  // Place a step in the first column after ALL of its prerequisites.
  const remaining = parents.map((p) => p.length);
  let ready = steps.map((_, i) => i).filter((i) => !remaining[i]);
  /** @type {number[][]} */
  const levels = [];
  let visited = 0;
  while (ready.length) {
    levels.push(ready);
    visited += ready.length;
    const next = [];
    for (const i of ready)
      for (const child of children[i]) {
        if (--remaining[child] === 0) next.push(child);
      }
    ready = next.sort((a, b) => a - b);
  }
  if (visited !== steps.length) return null;
  return { parents, children, levels, parallel: levels.some((level) => level.length > 1) };
}

// Keep the driver's chronology. Only group adjacent siblings whose full
// prerequisite sets agree. Equal depth alone doesn't imply a shared fork.
/** @param {NonNullable<ReturnType<typeof dependencies>> | null} graph
 * @param {number} count */
export function timelineGroups(graph, count) {
  /** @type {number[][]} */
  const groups = [];
  let previous = '';
  for (let i = 0; i < count; i++) {
    const parents = graph?.parents[i] ?? [];
    const key = [...parents].sort((a, b) => a - b).join(',');
    if (key && previous === key) groups[groups.length - 1].push(i);
    else groups.push([i]);
    previous = key;
  }
  return groups;
}

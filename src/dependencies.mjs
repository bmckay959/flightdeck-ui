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

// A fork adds one indentation level. Joining its branches closes that
// level, even when one sibling needed several extra steps.
/** @param {NonNullable<ReturnType<typeof dependencies>>} graph */
export function branchDepths(graph) {
  const depth = graph.parents.map(() => 0);
  for (const level of graph.levels)
    for (const i of level) {
      const parents = graph.parents[i];
      if (!parents.length) continue;
      const incoming = parents.map((p) => depth[p] + Number(graph.children[p].length > 1));
      depth[i] = Math.max(0, Math.min(...incoming) - Number(parents.length > 1));
    }
  return depth;
}

// Reserve a slot in each crossed column for long dependencies. This keeps
// a license gate, for example, clear of every intermediate build and test.
/** @param {NonNullable<ReturnType<typeof dependencies>>} graph */
export function graphLayout(graph) {
  const depth = graph.parents.map(() => 0);
  graph.levels.forEach((level, col) =>
    level.forEach((i) => {
      depth[i] = col;
    }),
  );
  const columns = graph.levels.map((level) => [...level]);
  const inputs = graph.parents.map(() => /** @type {number[]} */ ([]));
  const edges = graph.parents.flatMap((parents, to) =>
    parents.map((from) => {
      const via = [];
      let previous = from;
      for (let col = depth[from] + 1; col < depth[to]; col++) {
        const slot = inputs.length;
        columns[col].push(slot);
        inputs.push([previous]);
        via.push(slot);
        previous = slot;
      }
      inputs[to].push(previous);
      return { from, to, via };
    }),
  );
  const rows = Math.max(...columns.map((c) => c.length));
  const positions = inputs.map(() => ({ col: 0, row: 0 }));
  for (const [col, slots] of columns.entries()) {
    const center = (i) =>
      inputs[i].reduce((sum, p) => sum + positions[p].row, 0) / (inputs[i].length || 1);
    slots.sort((a, b) => center(a) - center(b));
    slots.forEach((i, r) => {
      positions[i] = { col, row: r + (rows - slots.length) / 2 };
    });
  }
  return { positions, edges, rows };
}

// A completed fork can still have unfinished children. Stop at the join
// shared with the other branches instead of counting their work twice.
/** @param {NonNullable<ReturnType<typeof dependencies>>} graph
 * @param {number[]} depths
 * @param {{status:string}[]} steps */
export function completedBranches(graph, depths, steps) {
  return steps.map((step, i) => {
    if (step.status !== 'completed') return false;
    const seen = new Set([i]);
    for (const node of seen) {
      for (const child of graph.children[node]) {
        if (depths[child] < depths[i]) continue;
        if (steps[child].status !== 'completed') return false;
        seen.add(child);
      }
    }
    return true;
  });
}

// The demo implements the same request boundary as the host driver.
// State belongs to this tab and is discarded on reload.
const hour = 3600000;
const definitions = [
  [
    'ProcessOrder',
    'workflows',
    'orders',
    'Validate order',
    'Reserve inventory',
    'Authorize payment',
    'Estimate shipping',
    'Dispatch order',
  ],
  ['SendReceipt', 'jobs', 'mail'],
  [
    'SyncInventory',
    'workflows',
    'catalog',
    'Fetch supplier feed',
    'Match products',
    'Check prices',
    'Check quantities',
    'Update stock',
  ],
  ['GenerateInvoice', 'jobs', 'billing'],
  [
    'OnboardCustomer',
    'workflows',
    'default',
    'Create account',
    'Set preferences',
    'Send welcome mail',
  ],
  ['RefreshSearchIndex', 'jobs', 'catalog'],
  ['CollectPayment', 'workflows', 'billing', 'Verify balance', 'Collect funds', 'Record payment'],
  ['ExportReport', 'jobs', 'reports'],
  [
    'FulfillShipment',
    'workflows',
    'orders',
    'Allocate stock',
    'Request carrier label',
    'Print packing slip',
    'Arrange pickup',
    'Notify customer',
  ],
  ['DeliverWebhook', 'jobs', 'events'],
];
const descriptions = {
  'Keyboard navigation':
    'Check tab order, focus visibility and keyboard controls across the release.',
  'Color contrast checks': 'Verify text and control contrast in both themes.',
  'Review accessibility':
    'Combine screen reader, keyboard and contrast results before packaging the web build.',
  'Review licenses': 'Wait for the license review batch to finish before deploying either package.',
  'Screen reader checks':
    'Verify navigation and announcements with a screen reader after automated accessibility checks pass.',
  'Contract tests': 'Check API responses against the published contract before packaging the API.',
  'Accessibility checks':
    'Check keyboard navigation, labels and color contrast before packaging the web build.',
  'Check prices': 'Compare supplier prices with the catalog.',
  'Check quantities': 'Check the available quantities at each warehouse.',
  'Validate order': 'Check the shipping address and verify that each item can be ordered.',
  'Reserve inventory': 'Hold the requested quantities until payment is authorized.',
  'Authorize payment': 'Ask the payment provider to approve the order total before dispatch.',
  'Dispatch order': 'Send the approved order to the warehouse for packing.',
  'Estimate shipping': 'Calculate delivery windows for the validated address.',
  'Fetch supplier feed': 'Download the latest availability from the supplier.',
  'Match products': 'Match supplier SKUs to products in the catalog.',
  'Update stock': 'Save the new quantities for the matched products.',
  'Create account': 'Create the customer profile and workspace.',
  'Set preferences': 'Apply the customer’s notification and language preferences.',
  'Send welcome mail': 'Send a welcome message with a link to the workspace.',
  'Verify balance': 'Check the unpaid balance on the invoice.',
  'Collect funds': 'Request payment for the outstanding amount.',
  'Record payment': 'Apply the payment to the invoice.',
  'Print packing slip': 'Prepare the itemized packing slip.',
  'Arrange pickup': 'Book a pickup window with the warehouse.',
  'Allocate stock': 'Assign the order to a warehouse with stock.',
  'Request carrier label': 'Get a shipping label and tracking number from the carrier.',
  'Notify customer': 'Send the tracking link to the customer.',
};
export function createMock(now = Date.now) {
  const start = now();
  let seed = 42;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const rows = [];
  for (let bucket = 0; bucket < 24; bucket++) {
    const count = [
      56, 42, 58, 43, 36, 44, 65, 59, 32, 38, 26, 30, 14, 18, 21, 15, 23, 47, 39, 48, 35, 26, 36,
      24,
    ][bucket];
    for (let j = 0; j < count; j++) {
      const i = rows.length;
      const [name, kind, queue, ...steps] =
        definitions[i < 10 ? i : Math.floor(random() * definitions.length)];
      const status =
        [
          'running',
          'completed',
          'failed',
          'completed',
          'waiting',
          'running',
          'completed',
          'failed',
          'running',
          'completed',
        ][i] ??
        (i < 40 && i % 4 === 0
          ? 'running'
          : i < 90 && i % 6 === 0
            ? 'waiting'
            : random() < 0.028
              ? 'failed'
              : 'completed');
      const duration_ms = Math.ceil(random() * (kind === 'jobs' ? 4800 : 52000)) + 50;
      const started_at = new Date(start - (bucket + (j + 1) / (count + 1)) * hour).toISOString();
      rows.push({
        name,
        kind,
        queue,
        started_at,
        id: (kind === 'jobs' ? 'jb_' : 'wf_') + (0xa257fc - i * 131).toString(16),
        status,
        duration_ms: ['waiting', 'running'].includes(status) ? null : duration_ms,
        revision: 1,
        retryable: status === 'failed',
        steps,
      });
    }
  }
  // The release has two independent test suites and a separate license gate.
  const release = [
    ['Prepare release', [], 'completed'],
    ['Build web', ['Prepare release'], 'completed'],
    ['Build API', ['Prepare release'], 'completed'],
    ['Review licenses', ['Prepare release'], 'waiting'],
    ['Browser checks', ['Build web'], 'completed'],
    ['Visual checks', ['Build web'], 'completed'],
    ['Accessibility checks', ['Build web'], 'completed'],
    ['Screen reader checks', ['Accessibility checks'], 'completed'],
    ['Keyboard navigation', ['Accessibility checks'], 'failed'],
    ['Color contrast checks', ['Accessibility checks'], 'running'],
    [
      'Review accessibility',
      ['Screen reader checks', 'Keyboard navigation', 'Color contrast checks'],
      'pending',
    ],
    ['Unit tests', ['Build API'], 'completed'],
    ['Integration tests', ['Build API'], 'running'],
    ['Contract tests', ['Build API'], 'running'],
    ['Package web', ['Browser checks', 'Visual checks', 'Review accessibility'], 'pending'],
    ['Package API', ['Unit tests', 'Integration tests', 'Contract tests'], 'pending'],
    ['Deploy release', ['Review licenses', 'Package web', 'Package API'], 'pending'],
    ['Notify team', ['Deploy release'], 'pending'],
  ];
  const releaseSteps = release.map(([name]) => name);
  const releasePlan = release.map(([, deps]) => deps.map((name) => releaseSteps.indexOf(name)));
  const releaseRun = {
    name: 'PublishRelease',
    kind: 'workflows',
    queue: 'releases',
    id: 'wf_release',
    started_at: new Date(start - 240000).toISOString(),
    revision: 1,
    status: 'failed',
    retryable: true,
    duration_ms: null,
    steps: releaseSteps,
  };
  rows.push(releaseRun);
  // Batch members are the same jobs returned by /executions and /jobs/{id}.
  // A workflow waiting for a batch resumes only after every member succeeds.
  const batches = [
    {
      name: 'Provision customer workspace',
      parent: rows[4],
      queue: 'accounts',
      names: ['Create profile', 'Sync preferences', 'Seed workspace', 'Index workspace'],
      states: ['completed', 'failed', 'completed', 'failed'],
    },
    {
      name: 'Prepare shipping labels',
      queue: 'orders',
      names: ['Print label', 'Pack slips', 'Book carrier', 'Notify warehouse'],
      states: ['completed', 'running', 'running', 'completed'],
    },
    {
      name: 'Publish catalog',
      queue: 'catalog',
      names: ['Index catalog', 'Refresh filters', 'Clear cache'],
      states: ['completed', 'completed', 'completed'],
    },
    {
      name: 'Release license review',
      parent: releaseRun,
      queue: 'releases',
      names: ['Check web dependencies', 'Check API dependencies', 'Review attribution notices'],
      states: ['completed', 'running', 'completed'],
    },
  ].map((seed, index) => {
    const id = 'batch-' + (index + 1);
    const started_at = new Date(
      start - (seed.parent === releaseRun ? 225000 : (index + 1) * 5 * 60000),
    ).toISOString();
    const jobs = seed.names.map((name, i) => {
      const status = seed.states[i];
      return {
        id: 'jb_' + id + '-' + i,
        batch_id: id,
        kind: 'jobs',
        name,
        queue: seed.queue,
        status,
        started_at,
        duration_ms: status === 'running' ? null : 500 + i * 230,
        revision: 1,
        retryable: status === 'failed',
        steps: [],
      };
    });
    rows.push(...jobs);
    return { id, name: seed.name, started_at, jobs, parent: seed.parent, revision: 1 };
  });
  function batchInfo(batch) {
    const counts = { completed: 0, running: 0, waiting: 0, failed: 0 };
    for (const job of batch.jobs) counts[job.status]++;
    return {
      id: batch.id,
      name: batch.name,
      started_at: batch.started_at,
      counts,
      total: batch.jobs.length,
      revision: batch.revision,
      status: counts.running
        ? 'running'
        : counts.waiting
          ? 'waiting'
          : counts.failed
            ? 'failed'
            : 'completed',
      retryable: counts.failed > 0 && batch.jobs.every((j) => j.status !== 'failed' || j.retryable),
    };
  }
  function summary({ steps, ...item }) {
    return item;
  }
  function attempt(status, message = null) {
    return { status, message };
  }
  for (const row of rows) {
    const names = row.steps.length ? row.steps : [row.name];
    const split = ['ProcessOrder', 'SyncInventory', 'FulfillShipment'].includes(row.name);
    const plan =
      row.id === 'wf_release'
        ? releasePlan
        : split
          ? [[], [0], [0], [0], [1, 2, 3]]
          : names.map((_, i) => (i ? [i - 1] : []));
    const key = (i) => 'step-' + (i + 1);
    const focus = Math.min(1, names.length - 1);
    row.steps = names.map((name, i) => {
      let status = i < focus ? 'completed' : i === focus ? row.status : 'pending';
      if (split)
        status = [
          'completed',
          'completed',
          row.status,
          row.status === 'running' ? 'running' : 'completed',
          'pending',
        ][i];
      if (row.name === 'FulfillShipment' && row.status === 'running')
        status = i === 0 ? 'running' : 'pending';
      if (row.status === 'completed') status = 'completed';
      if (row.id === 'wf_release') status = release[i][2];
      const attempts =
        status === 'pending'
          ? []
          : status === 'failed'
            ? Array.from({ length: 3 }, () =>
                attempt(
                  'failed',
                  'Upstream request timed out. No response received from the ' +
                    row.queue +
                    ' service.',
                ),
              )
            : [attempt(status)];
      return {
        id: key(i),
        retryable: row.kind === 'workflows' && status === 'failed',
        depends_on: plan[i].map(key),
        name,
        description: descriptions[name],
        status,
        attempts,
      };
    });
  }
  const onboarding = batches[0].parent;
  Object.assign(onboarding.steps[1], {
    batch_id: batches[0].id,
    name: 'Provision workspace',
    description: 'Wait for all account setup jobs to succeed.',
  });
  const licenseBatch = batches.find((b) => b.parent === releaseRun);
  releaseRun.steps.find((step) => step.name === 'Review licenses').batch_id = licenseBatch.id;
  batches.sort((a, b) => b.started_at.localeCompare(a.started_at));
  rows.sort((a, b) => b.started_at.localeCompare(a.started_at));

  function retryRow(row, targets) {
    for (const step of targets) {
      step.status = 'running';
      step.retryable = false;
      step.attempts.push(attempt('running'));
    }
    const failed = row.steps.some((s) => s.status === 'failed');
    Object.assign(row, {
      status: failed ? 'failed' : 'running',
      revision: row.revision + 1,
      retryable: failed,
      duration_ms: null,
    });
  }
  function advanceBatch(batch) {
    const job = batch.jobs.find((j) => j.status === 'running');
    if (!job) return;
    job.status = 'completed';
    job.duration_ms = now() - Date.parse(job.started_at);
    job.revision++;
    job.steps[0].status = 'completed';
    job.steps[0].attempts.at(-1).status = 'completed';
    batch.revision++;
    if (batch.parent && batchInfo(batch).status === 'completed') {
      const parent = batch.parent;
      const step = parent.steps.find((s) => s.batch_id === batch.id);
      finishStep(parent, step);
    }
  }
  // Advance one in-flight branch per click so a reviewer can inspect the barrier.
  function advance(id, revision) {
    const batch = batches.find((b) => b.id === id);
    if (batch) {
      if (batch.revision === revision) advanceBatch(batch);
      return;
    }
    const row = rows.find((r) => r.id === id && r.kind === 'workflows');
    if (!row || row.status !== 'running' || row.revision !== revision) return;
    const current = row.steps.find((s) => s.status === 'running');
    if (!current) return;
    finishStep(row, current);
  }
  function finishStep(row, current) {
    current.status = 'completed';
    current.attempts.at(-1).status = 'completed';
    const done = new Set(row.steps.filter((s) => s.status === 'completed').map((s) => s.id));
    for (const step of row.steps) {
      if (step.status === 'pending' && step.depends_on.every((id) => done.has(id))) {
        step.status = 'running';
        step.attempts.push(attempt('running'));
      }
    }
    row.revision++;
    // Finishing an independent batch cannot clear a failed sibling or bypass a join.
    row.status =
      ['failed', 'running', 'waiting'].find((status) =>
        row.steps.some((step) => step.status === status),
      ) ?? 'completed';
    if (done.size === row.steps.length) {
      row.status = 'completed';
      row.duration_ms = now() - Date.parse(row.started_at);
    }
  }
  async function requestHandler(request) {
    const url = new URL(request.url);
    const path = url.pathname.split('/api/v1/').pop();
    const q = url.searchParams;
    const error = (status, message) => Response.json({ message }, { status });
    if (request.method === 'GET' && path === 'capabilities')
      return Response.json({
        api_version: '1',
        driver: 'Demo driver',
        features: {
          workflows: true,
          jobs: true,
          workflow_retry: true,
          job_retry: true,
          step_retry: true,
          batches: true,
          batch_retry: true,
        },
      });
    if (request.method === 'GET' && (path === 'overview' || path === 'executions')) {
      const hours = Number(q.get('hours') ?? 24);
      if (![1, 6, 24].includes(hours)) return error(400, 'Invalid window.');
      const end = now(),
        since = end - hours * hour;
      const recent = rows.filter((r) => Date.parse(r.started_at) >= since);
      if (path === 'overview') {
        const counts = { completed: 0, running: 0, waiting: 0, failed: 0 };
        const series = Array.from({ length: 24 }, (_, i) => ({
          start: new Date(since + (i * hours * hour) / 24).toISOString(),
          jobs: 0,
          workflows: 0,
        }));
        for (const r of recent) {
          counts[r.status]++;
          series[
            Math.min(23, Math.floor(((Date.parse(r.started_at) - since) * 24) / (hours * hour)))
          ][r.kind]++;
        }
        return Response.json({ counts, series });
      }
      const match = recent.filter(
        (r) =>
          (!q.get('kind') || q.get('kind') === r.kind) &&
          (!q.get('status') || q.get('status') === r.status) &&
          [r.name, r.queue, r.id].some((s) =>
            s.toLowerCase().includes((q.get('q') || '').toLowerCase()),
          ),
      );
      const offset = Number(q.get('offset') || 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return error(400, 'Invalid offset.');
      return Response.json({
        total: match.length,
        items: match.slice(offset, offset + 10).map(summary),
      });
    }
    const parts = path.split('/');
    const [kind, id, action] = parts;
    if (kind === 'batches') {
      const offset = Number(q.get('offset') || 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return error(400, 'Invalid offset.');
      if (!id && request.method === 'GET') {
        const hours = Number(q.get('hours') ?? 24);
        if (![1, 6, 24].includes(hours)) return error(400, 'Invalid window.');
        const matching = batches.filter((b) => Date.parse(b.started_at) >= now() - hours * hour);
        return Response.json({
          items: matching.slice(offset, offset + 10).map(batchInfo),
          total: matching.length,
        });
      }
      const batch = batches.find((b) => b.id === id);
      if (!batch) return error(404, 'Unknown batch.');
      if (!action && request.method === 'GET') {
        const members = batch.jobs.filter((j) => !q.get('status') || j.status === q.get('status'));
        return Response.json({
          ...batchInfo(batch),
          jobs: { items: members.slice(offset, offset + 10).map(summary), total: members.length },
        });
      }
      if (action === 'retry' && request.method === 'POST' && parts.length === 3) {
        const payload = await request.json().catch(() => null);
        if (!Number.isSafeInteger(payload?.revision)) return error(400, 'Revision required.');
        if (batch.revision !== payload.revision || !batchInfo(batch).counts.failed)
          return error(409, 'Batch changed.');
        if (!batchInfo(batch).retryable) return error(403, 'Retry unavailable.');
        for (const job of batch.jobs) if (job.status === 'failed') retryRow(job, job.steps);
        batch.revision++;
        return Response.json(batchInfo(batch));
      }
      return error(405, 'Unsupported action.');
    }
    const single =
      kind === 'workflows' && action === 'steps' && parts.length === 5 && parts[4] === 'retry';
    const row = rows.find((r) => r.kind === kind && r.id === id);
    if (!row) return error(404, 'Execution not found.');
    if (!action && request.method === 'GET') return Response.json(row);
    if ((single || (action === 'retry' && parts.length === 3)) && request.method === 'POST') {
      const payload = await request.json().catch(() => null);
      const revision = payload?.revision;
      if (!Number.isSafeInteger(revision)) return error(400, 'A revision is required.');
      if (revision !== row.revision || row.status !== 'failed')
        return error(409, 'Execution changed. Refresh before retrying.');
      const targets = single
        ? row.steps.filter((s) => s.id === parts[3])
        : row.steps.filter((s) => s.status === 'failed');
      if (!targets.length) return error(404, 'Step not found.');
      if (single && targets[0].status !== 'failed') return error(409, 'Step is not failed.');
      if (single ? !targets[0].retryable : !row.retryable)
        return error(403, 'Retry is unavailable.');
      retryRow(row, targets);
      if (row.batch_id) batches.find((b) => b.id === row.batch_id).revision++;
      return Response.json(row);
    }
    return error(405, 'Unsupported action.');
  }
  return Object.assign(requestHandler, { advance });
}

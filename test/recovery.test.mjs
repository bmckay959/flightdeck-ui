import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMock } from '../src/mock.mjs';
import { dependencies, timelineGroups } from '../src/dependencies.mjs';

function demo() {
  const driver = createMock();
  const request = (path, revision) =>
    driver(
      new Request(
        'https://example.org/api/v1/' + path,
        revision === undefined ? {} : { method: 'POST', body: JSON.stringify({ revision }) },
      ),
    );
  const get = async (path) => (await request(path)).json();
  return { request, get, advance: driver.advance };
}
test('timeline indents nested forks under the actual parent and rejoins them independently', async () => {
  const { get, advance } = demo();
  const path = 'workflows/wf_release';
  let row = await get(path);
  const graph = dependencies(row.steps);
  const names = (ids) => ids.map((i) => row.steps[i].name);
  const index = (name) => row.steps.findIndex((step) => step.name === name);
  const status = (name) => row.steps[index(name)].status;
  const groups = timelineGroups(graph, row.steps.length)
    .filter((g) => g.length > 1)
    .map(names);
  assert.deepEqual(groups, [
    ['Build web', 'Build API', 'Review licenses'],
    ['Browser checks', 'Visual checks', 'Accessibility checks'],
    ['Unit tests', 'Integration tests', 'Contract tests'],
  ]);
  const requires = (name) => names(graph.parents[index(name)]);
  assert.deepEqual(requires('Screen reader checks'), ['Accessibility checks']);
  assert.deepEqual(requires('Package web'), [
    'Browser checks',
    'Visual checks',
    'Screen reader checks',
  ]);
  assert.deepEqual(requires('Package API'), groups[2]);
  assert.deepEqual(requires('Deploy release'), ['Review licenses', 'Package web', 'Package API']);
  const next = async () => {
    advance(row.id, row.revision);
    row = await get(path);
  };
  assert.equal(status('Contract tests'), 'running');
  await next(); // Browser checks
  assert.equal(status('Screen reader checks'), 'pending');
  await next(); // Accessibility checks
  assert.equal(status('Screen reader checks'), 'running');
  assert.equal(status('Package web'), 'pending');
  await next(); // Screen reader checks
  assert.equal(status('Package web'), 'running');
  await next(); // Unit tests
  await next(); // Integration tests
  assert.equal(status('Package API'), 'pending');
  await next(); // Contract tests
  assert.equal(status('Package API'), 'running');
  assert.equal(status('Deploy release'), 'pending');
  for (let n = 0; n < row.steps.length && row.status === 'running'; n++) await next();
  assert.equal(row.status, 'completed');
});
test('targeted retry preserves siblings, failure evidence and the join barrier', async () => {
  const { get, request } = demo();
  const { items } = await get('executions?kind=workflows&status=failed');
  const path = 'workflows/' + items[0].id;
  const before = await get(path);
  const retry = (id) => request(path + '/steps/' + id + '/retry', before.revision);
  assert.equal((await retry('missing')).status, 404);
  assert.equal((await retry(before.steps[0].id)).status, 409);
  const id = before.steps[2].id;
  assert.equal((await retry(id)).status, 200);
  assert.equal((await retry(id)).status, 409);
  const after = await get(path);
  assert.equal(after.steps[2].status, 'running');
  assert.equal(after.steps[2].retryable, false);
  assert.deepEqual(after.steps[2].attempts.slice(0, -1), before.steps[2].attempts);
  for (const i of [0, 1, 3, 4]) assert.deepEqual(before.steps[i], after.steps[i]);
});
test('batch retry targets all failures and wakes its waiting workflow only after success', async () => {
  const { get, request, advance } = demo();
  const path = 'batches/batch-1';
  const before = await get(path);
  const parent = 'workflows/' + (await get('executions?kind=workflows&status=waiting')).items[0].id;
  assert.equal((await get(parent)).steps[1].batch_id, before.id);
  assert.equal((await get(path + '?status=failed')).jobs.total, 2);
  assert.equal((await request(path + '/retry', before.revision)).status, 200);
  assert.equal((await request(path + '/retry', before.revision)).status, 409);
  const after = await get(path);
  assert.equal(after.counts.running, 2);
  for (const job of before.jobs.items.filter((j) => j.status === 'completed'))
    assert.deepEqual(
      after.jobs.items.find((j) => j.id === job.id),
      job,
    );
  advance(after.id, after.revision);
  assert.equal((await get(parent)).status, 'waiting');
  advance(after.id, (await get(path)).revision);
  assert.equal((await get(parent)).steps[2].status, 'running');
  assert.equal((await get(path)).status, 'completed');
});
test('a single job retry invalidates a pending batch confirmation', async () => {
  const { get, request } = demo();
  const path = 'batches/batch-1';
  const batch = await get(path);
  const job = batch.jobs.items.find((j) => j.status === 'failed');
  assert.equal((await request('jobs/' + job.id + '/retry', job.revision)).status, 200);
  assert.equal((await request(path + '/retry', batch.revision)).status, 409);
  assert.equal((await get(path)).counts.failed, 1);
});

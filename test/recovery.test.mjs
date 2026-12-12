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
  assert.deepEqual(timelineGroups(graph, row.steps.length), [
    [0],
    [1, 2, 3],
    [4, 5, 6],
    [7, 8],
    [9],
    [10],
    [11],
    [12],
  ]);
  assert.deepEqual(graph.parents[11], [3, 9, 10]);
  assert.deepEqual(graph.parents[9], [4, 5, 6]);
  assert.equal(row.steps[6].name, 'Accessibility checks');
  advance(row.id, row.revision);
  row = await get(path);
  assert.equal(row.steps[6].status, 'running');
  assert.equal(row.steps[9].status, 'pending');
  advance(row.id, row.revision);
  row = await get(path);
  assert.equal(row.steps[9].status, 'running');
  assert.equal(row.steps[11].status, 'pending');
  assert.equal(row.steps[10].status, 'pending');
  for (let n = 0; n < 10 && row.status === 'running'; n++) {
    advance(row.id, row.revision);
    row = await get(path);
  }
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

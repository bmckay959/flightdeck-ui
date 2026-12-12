import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMock } from '../src/mock.mjs';
import {
  dependencies,
  timelineGroups,
  graphLayout,
  branchDepths,
  completedBranches,
} from '../src/dependencies.mjs';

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
test('nested forks have distinct lanes, matching timeline depths and accurate branch counts', async () => {
  const row = await demo().get('workflows/wf_release');
  const graph = dependencies(row.steps);
  const names = (ids) => ids.map((i) => row.steps[i].name);
  const groups = timelineGroups(graph, row.steps.length).filter((g) => g.length > 1);
  assert.deepEqual(groups.map(names), [
    ['Build web', 'Build API', 'Review licenses'],
    ['Browser checks', 'Visual checks', 'Accessibility checks'],
    ['Screen reader checks', 'Keyboard navigation', 'Color contrast checks'],
    ['Unit tests', 'Integration tests', 'Contract tests'],
  ]);
  const depths = branchDepths(graph);
  assert.deepEqual(depths, [0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 2, 2, 2, 2, 1, 1, 0, 0]);
  const complete = completedBranches(graph, depths, row.steps);
  assert.deepEqual(
    groups.map((group) => group.filter((i) => complete[i]).length),
    [0, 2, 1, 1],
  );
  const { positions, edges } = graphLayout(graph);
  assert.equal(new Set(positions.map((p) => p.col + ',' + p.row)).size, positions.length);
  for (const { from, to, via } of edges) {
    const route = [from, ...via, to];
    for (let i = 1; i < route.length; i++)
      assert.equal(positions[route[i]].col, positions[route[i - 1]].col + 1);
  }
});

for (const batchFirst of [true, false])
  test(
    'release joins wait for all checks, batch finishes ' + (batchFirst ? 'first' : 'last'),
    async () => {
      const { get, request, advance } = demo();
      const path = 'workflows/wf_release';
      let row = await get(path);
      const step = (name) => row.steps.find((s) => s.name === name);
      const license = async () => {
        const batch = await get('batches/' + step('Review licenses').batch_id);
        advance(batch.id, batch.revision);
        row = await get(path);
        assert.equal(step('Review licenses').status, 'completed');
      };
      const next = async () => {
        advance(row.id, row.revision);
        row = await get(path);
      };
      if (batchFirst) await license();
      assert.equal(row.status, 'failed');
      const failed = step('Keyboard navigation');
      assert.equal(failed.status, 'failed');
      const retry = await request(path + '/steps/' + failed.id + '/retry', row.revision);
      row = await retry.json();
      assert.equal(step('Screen reader checks').attempts.length, 1);
      assert.equal(step('Keyboard navigation').attempts.length, failed.attempts.length + 1);
      await next();
      assert.equal(step('Review accessibility').status, 'pending');
      await next();
      assert.equal(step('Review accessibility').status, 'running');
      assert.equal(step('Package web').status, 'pending');
      await next();
      assert.equal(step('Package web').status, 'running');
      await next();
      assert.equal(step('Package API').status, 'pending');
      await next();
      assert.equal(step('Package API').status, 'running');
      await next();
      assert.equal(step('Deploy release').status, 'pending');
      await next();
      if (!batchFirst) {
        assert.equal(row.status, 'waiting');
        assert.equal(step('Deploy release').status, 'pending');
        await license();
      }
      assert.equal(step('Deploy release').status, 'running');
      await next();
      await next();
      assert.equal(row.status, 'completed');
      assert.ok(row.steps.every((s) => s.status === 'completed'));
    },
  );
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

import test from 'node:test';
import assert from 'node:assert/strict';
import { createMock } from '../src/mock.mjs';
import { dependencies } from '../src/dependencies.mjs';
const node = (id, ...depends_on) => ({ id, depends_on });
test('place joins after the deepest dependency regardless of input order', () => {
  const graph = dependencies([
    node('E', 'B', 'C', 'D'),
    node('C', 'A'),
    node('A'),
    node('B', 'A'),
    node('D', 'B'),
  ]);
  assert.deepEqual(graph.levels, [[2], [1, 3], [4], [0]]);
  assert.deepEqual(graph.parents[0], [3, 1, 4]);
  assert.deepEqual(graph.children[2], [1, 3]);
  assert.equal(dependencies([node('A'), node('B', 'A')]).parallel, false);
});
test('invalid graphs fall back to the timeline', () => {
  for (const plan of [
    [],
    [{}],
    [node('A', 'missing')],
    [node('A', 'A')],
    [node('A'), node('A')],
    [node('A'), node('B', 'A', 'A')],
    [node('A', 'B'), node('B', 'A')],
  ])
    assert.equal(dependencies(plan), null);
});
test('three branches start together and all must complete before the join can run', async () => {
  const driver = createMock();
  const get = async (path) =>
    (await driver(new Request('https://demo.invalid/api/v1/' + path))).json();
  const { items } = await get('executions?kind=workflows&q=FulfillShipment');
  const id = items[0].id;
  let row = await get('workflows/' + id);
  assert.deepEqual(dependencies(row.steps).levels, [[0], [1, 2, 3], [4]]);
  for (const expected of [
    ['completed', 'running', 'running', 'running', 'pending'],
    ['completed', 'completed', 'running', 'running', 'pending'],
    ['completed', 'completed', 'completed', 'running', 'pending'],
    ['completed', 'completed', 'completed', 'completed', 'running'],
    ['completed', 'completed', 'completed', 'completed', 'completed'],
  ]) {
    driver.advance(id, row.revision);
    driver.advance(id, row.revision);
    row = await get('workflows/' + id);
    assert.deepEqual(
      row.steps.map((s) => s.status),
      expected,
    );
  }
  assert.equal(row.status, 'completed');
});

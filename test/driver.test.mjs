import test from 'node:test';
import assert from 'node:assert/strict';
import { createMock } from '../src/mock.mjs';
import spec from '../openapi.json' with { type: 'json' };

function client() {
  const driver = createMock(() => Date.UTC(2026, 0, 1));
  return (path, revision) =>
    driver(
      new Request(
        'https://example.org/tools/api/v1/' + path,
        revision === undefined ? {} : { method: 'POST', body: JSON.stringify({ revision }) },
      ),
    );
}

test('advertised driver capabilities cover both resources and retry actions', async () => {
  const get = client();
  const caps = await (await get('capabilities')).json();
  assert.equal(caps.api_version, '1');
  assert.deepEqual(
    Object.keys(caps.features).sort(),
    Object.keys(spec.components.schemas.Capabilities.properties.features.properties).sort(),
  );
  for (const key in caps.features) assert.equal(caps.features[key], true);
});

test('time buckets, filters and paged results reconcile', async () => {
  const get = client();
  for (const hours of [1, 6, 24]) {
    const overview = await (await get('overview?hours=' + hours)).json();
    const all = await (await get('executions?hours=' + hours)).json();
    assert.equal(overview.series.length, 24);
    assert.equal(
      Object.values(overview.counts).reduce((a, b) => a + b, 0),
      all.total,
    );
    for (const kind of ['workflows', 'jobs']) {
      const list = await (await get('executions?hours=' + hours + '&kind=' + kind)).json();
      assert.equal(
        overview.series.reduce((n, item) => n + item[kind], 0),
        list.total,
      );
      assert(list.items.every((item) => item.kind === kind));
    }
  }
  const page = await (await get('executions?offset=10')).json();
  const first = await (await get('executions')).json();
  assert.equal(new Set([...first.items, ...page.items].map((r) => r.id)).size, 20);
  const found = await (await get('executions?q=' + page.items[0].id)).json();
  assert.deepEqual(found.items, [page.items[0]]);
  assert.equal((await get('overview?hours=99')).status, 400);
  assert.equal((await get('jobs/missing')).status, 404);
});

for (const kind of ['workflows', 'jobs'])
  test(kind + ' retry preserves history and rejects simultaneous duplicate actions', async () => {
    const get = client();
    const list = await (await get('executions?kind=' + kind + '&status=failed')).json();
    assert.ok(list.items.every((r) => r.status === 'failed'));
    const item = list.items[0],
      path = kind + '/' + item.id;
    const before = await (await get(path)).json();
    const failed = before.steps.findIndex((s) => s.status === 'failed');
    assert.ok(before.steps[failed].attempts[0].message);
    const retry = () => get(path + '/retry', item.revision);
    const responses = await Promise.all([retry(), retry()]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
    const after = await (await get(path)).json();
    assert.equal(after.status, 'running');
    assert.equal(after.retryable, false);
    assert.deepEqual(after.steps[failed].attempts.slice(0, -1), before.steps[failed].attempts);
    const updated = await (await get('executions?kind=' + kind + '&status=failed')).json();
    assert.equal(updated.total, list.total - 1);
    assert.equal((await get(path + '/retry', after.revision)).status, 409);
  });

test('invalid offsets and missing retry revisions are rejected', async () => {
  const get = client();
  assert.equal((await get('executions?offset=-1')).status, 400);
  const { items } = await (await get('executions?status=failed')).json();
  const path = items[0].kind + '/' + items[0].id;
  assert.equal((await get(path + '/retry', null)).status, 400);
  assert.equal((await (await get(path)).json()).status, 'failed');
});

test('mock responses satisfy the OpenAPI shapes', async () => {
  function check(value, schema) {
    if (schema.$ref) return check(value, spec.components.schemas[schema.$ref.split('/').pop()]);
    if (schema.allOf) return schema.allOf.forEach((child) => check(value, child));
    if (schema.nullable && value === null) return;
    if (schema.enum) assert.ok(schema.enum.includes(value));
    if (schema.type === 'array') {
      assert.ok(Array.isArray(value));
      assert.ok(
        value.length <= (schema.maxItems ?? Infinity) && value.length >= (schema.minItems ?? 0),
      );
      return value.forEach((item) => check(item, schema.items));
    }
    if (schema.type === 'integer')
      return assert.ok(Number.isInteger(value) && value >= schema.minimum);
    assert.equal(typeof value, schema.type);
    if (schema.type === 'object')
      for (const field of Object.keys(schema.properties)) {
        if (schema.required.includes(field) || field in value)
          check(value[field], schema.properties[field]);
      }
  }
  for (const [path, methods] of Object.entries(spec.paths)) {
    const request = client();
    const { items } = await (await request('executions?kind=workflows&status=failed')).json();
    const row = await (await request('workflows/' + items[0].id)).json();
    const id = path.includes('/batches') ? 'batch-1' : row.id;
    const target = path
      .replace('/api/v1/', '')
      .replace('{kind}', 'workflows')
      .replace('{id}', id)
      .replace('{step}', row.steps.find((s) => s.status === 'failed').id);
    const response = await request(target, methods.post ? 1 : undefined);
    assert.equal(response.status, 200);
    check(
      await response.json(),
      (methods.get ?? methods.post).responses['200'].content['application/json'].schema,
    );
  }
});

test('workflow steps distinguish recorded work from upcoming plans', async () => {
  const get = client();
  const { items } = await (await get('executions?kind=workflows&status=running')).json();
  const { steps } = await (await get('workflows/' + items[0].id)).json();
  assert.deepEqual(
    steps.map((s) => s.status),
    ['completed', 'completed', 'running', 'running', 'pending'],
  );
  assert.ok(steps.slice(4).every((s) => s.description && s.attempts.length === 0));
  assert.ok(steps.slice(0, 4).every((s) => s.attempts.length > 0));
});

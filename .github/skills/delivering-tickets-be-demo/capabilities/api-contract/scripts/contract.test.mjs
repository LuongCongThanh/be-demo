import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_CONFIG, mergeConfig } from '../../../scripts/lib/config.mjs';
import { baseState, makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { checkContract } from './check-contract.mjs';
import { contractDiff, scopedContract } from './contract.mjs';

const doc = (qtyType = 'integer', example = 1) => ({
  openapi: '3.0.0',
  paths: {
    '/orders': { get: { responses: { 200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Order' } } } } } } },
    '/orders/{id}': { get: { parameters: [{ name: 'id', in: 'path' }] } },
    '/users': { get: { responses: { 200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } } } } },
  },
  components: {
    schemas: {
      Order: { type: 'object', properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Item' } } } },
      Item: { type: 'object', properties: { qty: { type: qtyType, example } } },
      User: { type: 'object' },
    },
  },
});

test('scopedContract keeps matching paths and their schemas, without examples', () => {
  const scoped = scopedContract(doc(), '^/orders');
  assert.equal(scoped.pathCount, 2);
  assert.deepEqual(Object.keys(scoped.contract.schemas), ['Item', 'Order']);
  assert.equal(scoped.contract.schemas.Item.properties.qty.example, undefined);
  assert.equal(scopedContract(doc('integer', 99), '^/orders').sha, scoped.sha);
  assert.notEqual(scopedContract(doc('string'), '^/orders').sha, scoped.sha);
  const swagger2 = scopedContract({ swagger: '2.0', paths: { '/a': { get: { schema: { $ref: '#/definitions/A' } } } }, definitions: { A: { type: 'string' } } }, '^/a');
  assert.deepEqual(swagger2.contract.schemas, { A: { type: 'string' } });
});

test('contractDiff lists changed leaves', () => {
  assert.deepEqual(contractDiff({ a: { b: 1, c: [1] } }, { a: { b: 2, c: [1], d: {} } }), ['a.b: 1 -> 2', 'a.d: undefined -> {}']);
  assert.deepEqual(contractDiff({ a: 1 }, { a: 1 }), []);
});

test('checkContract saves, compares and accepts a contract', async () => {
  const project = makeProject({ files: { 'api.json': doc(), '.delivery/proj-1/state.json': baseState() } });
  const config = mergeConfig(DEFAULT_CONFIG, { capabilities: { 'api-contract': { enabled: true, source: 'api.json' } } });
  const check = options => checkContract({ config, key: 'PROJ-1', cwd: project.root, now: () => '2026-12-14T00:00:00Z', ...options });
  try {
    assert.equal((await check({})).code, 2);
    let result = await check({ pattern: '^/orders' });
    assert.equal(result.code, 1);
    assert.match(result.lines[0], /^CONTRACT NEW scoped [0-9a-f]{12} \(2 paths · 2 schemas\)$/);
    assert.match(result.lines[1], /not saved yet/);

    result = await check({ pattern: '^/orders', accept: true });
    assert.equal(result.code, 0);
    const saved = project.json('.delivery/proj-1/state.json').sources.apiContract;
    assert.deepEqual({ ...saved, scopedSha256: 'x', version: 'x' }, { source: 'api.json', pattern: '^/orders', scopedSha256: 'x', version: 'x', snapshot: '.delivery/proj-1/sources/api-contract.json', fetchedAt: '2026-12-14T00:00:00Z' });
    assert.ok(existsSync(path.join(project.root, saved.snapshot)));

    result = await check({});
    assert.equal(result.code, 0);
    assert.match(result.lines[0], /^CONTRACT SAME/);

    project.write('api.json', doc('string'));
    result = await check({});
    assert.equal(result.code, 1);
    assert.match(result.lines[0], new RegExp(`^CONTRACT CHANGED ${saved.scopedSha256} -> [0-9a-f]{12} \\(1 fields\\)$`));
    assert.equal(result.lines[1], '  schemas.Item.properties.qty.type: "integer" -> "string"');
    assert.equal((await check({ accept: true })).code, 0);
    assert.match((await check({})).lines[0], /CONTRACT SAME/);

    assert.match((await check({ pattern: '^/nothing' })).lines[0], /CONTRACT RED: no path matches/);
    const fetchImpl = async () => ({ ok: true, status: 200, text: async () => JSON.stringify(doc('string')) });
    assert.match((await check({ source: 'https://dev.example.com/docs.json', fetchImpl })).lines[0], /CONTRACT SAME/);
    const failing = async () => ({ ok: false, status: 503 });
    await assert.rejects(check({ source: 'https://dev.example.com/docs.json', fetchImpl: failing }), /HTTP 503/);
    project.write('api.yaml', 'openapi: 3.0.0');
    await assert.rejects(check({ source: 'api.yaml' }), /only JSON contracts/);
    assert.equal((await checkContract({ config, key: 'PROJ-2', cwd: project.root })).code, 2);
  } finally {
    project.cleanup();
  }
});

test('check-contract CLI', () => {
  const project = makeProject({ config: { capabilities: { 'api-contract': { enabled: true, source: 'api.json' } } }, files: { 'api.json': doc(), '.delivery/proj-1/state.json': baseState() } });
  try {
    const script = '../capabilities/api-contract/scripts/check-contract.mjs';
    let result = runScript(project, script, ['--key', 'PROJ-1', '--pattern', '^/orders', '--accept']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /ACCEPTED [0-9a-f]{12}: snapshot \.delivery\/proj-1\/sources\/api-contract\.json/);
    assert.match(runScript(project, script, ['--key', 'PROJ-1']).out, /CONTRACT SAME/);
    result = runScript(project, script, ['--key', 'PROJ-1', '--source', 'missing.json']);
    assert.equal(result.code, 2);
    assert.match(result.out, /CONTRACT RED: no contract file missing\.json/);
    assert.equal(runScript(project, script).code, 2);
  } finally {
    project.cleanup();
  }
});

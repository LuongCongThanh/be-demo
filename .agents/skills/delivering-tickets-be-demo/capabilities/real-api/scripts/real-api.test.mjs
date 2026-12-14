import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { mergeConfig, DEFAULT_CONFIG } from '../../../scripts/lib/config.mjs';
import { baseState, makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { loadEnv, parseDotenv, pickFields, redact, resolveAuth, runApi, tokenFromStorageState } from './api.mjs';
import { analyseSchedule } from './real-api-schedule.mjs';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';

test('analyseSchedule orders tests and guards one-shot data', () => {
  const ok = analyseSchedule([
    { id: 'T3', consumes: ['blocked-run'], dependsOn: ['T2'], mutates: true, retries: 0 },
    { id: 'T1', needs: ['blocked-run'] },
    { id: 'T2', needs: ['blocked-run'], dependsOn: ['T1'] },
  ]);
  assert.deepEqual(ok, { order: ['T1', 'T2', 'T3'], problems: [] });
  const bad = analyseSchedule([
    { id: 'A', consumes: ['r'], mutates: true },
    { id: 'B', consumes: ['r'], dependsOn: ['B', 'Z'], mutates: true, retries: 0 },
    { id: 'C', needs: ['r'] },
    { id: 'D', dependsOn: ['E'] },
    { id: 'E', dependsOn: ['D'] },
    { id: 'A' },
  ]).problems;
  for (const expected of [
    'test ids must be unique', 'A: a write needs retries = 0', 'B: cannot depend on itself', 'B: missing dependency Z',
    'r: consumed by several tests: A, B', 'r: C must run before A consumes it (add a dependsOn path)',
  ]) assert.ok(bad.includes(expected), expected);
  assert.ok(bad.some(problem => /^dependency cycle: .*D.*E/.test(problem)));
});

test('check-schedule CLI', () => {
  const project = makeProject({ files: { '.delivery/proj-1/real-api-schedule.json': { tests: [{ id: 'T1' }, { id: 'T2', dependsOn: ['T1'] }] } } });
  try {
    const script = '../capabilities/real-api/scripts/check-schedule.mjs';
    let result = runScript(project, script, ['--key', 'PROJ-1']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /SCHEDULE OK: T1 -> T2/);
    project.write('.delivery/proj-1/real-api-schedule.json', [{ id: 'T1', mutates: true }]);
    result = runScript(project, script, ['--key', 'PROJ-1']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL schedule: T1: a write needs retries = 0/);
    project.write('.delivery/proj-1/real-api-schedule.json', { nope: 1 });
    assert.equal(runScript(project, script, ['--key', 'PROJ-1']).code, 2);
    assert.match(runScript(project, script, ['--key', 'PROJ-2']).out, /Missing \.delivery\/proj-2\/real-api-schedule\.json/);
    assert.equal(runScript(project, script).code, 2);
  } finally {
    project.cleanup();
  }
});

test('env, storage state and field helpers', () => {
  assert.deepEqual(parseDotenv('A=1\nexport B="two words"\nC=3 # note\n# D=4\nbad line\nE=\'x#y\''), { A: '1', B: 'two words', C: '3', E: 'x#y' });
  const project = makeProject({ git: false, files: { '.env': 'A=env\nB=env', '.env.local': 'A=local' } });
  try {
    assert.deepEqual(loadEnv({ cwd: project.root, env: { B: 'process' } }), { A: 'local', B: 'process' });
  } finally {
    project.cleanup();
  }
  const storage = { origins: [{ localStorage: [{ name: 'auth', value: JSON.stringify({ accessToken: 'tok-1' }) }, { name: 'plain', value: 'tok-2' }] }], cookies: [{ name: 'sid', value: 'tok-3' }] };
  assert.equal(tokenFromStorageState(storage, 'auth'), 'tok-1');
  assert.equal(tokenFromStorageState(storage, 'plain'), 'tok-2');
  assert.equal(tokenFromStorageState(storage, 'sid'), 'tok-3');
  assert.equal(tokenFromStorageState(storage, 'none'), null);
  assert.deepEqual(pickFields([{ a: 1, b: { c: 2 }, d: 3 }], ['a', 'b.c']), [{ a: 1, 'b.c': 2 }]);
  assert.deepEqual(pickFields({ data: [{ a: 1, z: 0 }], total: 1 }, ['a']), { data: [{ a: 1 }], total: 1 });
  assert.deepEqual(pickFields({ a: 1, z: 0 }, []), { a: 1, z: 0 });
  assert.equal(redact(`url https://s3.example.com/f.csv?${'X'.repeat(70)} token ${JWT}`), 'url https://s3.example.com/f.csv?… token [redacted]');
  assert.deepEqual(resolveAuth({ options: { roles: {} }, role: 'admin', env: {}, cwd: '.' }), { error: 'unknown role admin; roles: none' });
  assert.deepEqual(resolveAuth({ options: {}, env: {}, cwd: '.' }), { headers: {}, missing: null });
});

function startServer() {
  const seen = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      seen.push({ method: request.method, url: request.url, auth: request.headers.authorization, body });
      response.setHeader('Content-Type', 'application/json');
      if (request.url === '/api/missing') {
        response.statusCode = 404;
        response.end('{"message":"not found"}');
      } else if (request.method === 'GET') {
        response.end(JSON.stringify({ data: [{ id: 1, total: 5, owner: { name: 'A' }, token: JWT }] }));
      } else {
        response.statusCode = 201;
        response.end(JSON.stringify({ id: 'ORD-9' }));
      }
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, seen, port: server.address().port })));
}

test('api.mjs reads, refuses unapproved writes, logs approved ones, never prints the token', async () => {
  const { server, seen, port } = await startServer();
  const project = makeProject({
    files: {
      '.delivery/proj-1/state.json': baseState({ approvedMutations: ['create order for demo'] }),
      '.env.local': `API_BASE=http://127.0.0.1:${port}/api`,
      'auth/admin.json': { origins: [{ localStorage: [{ name: 'accessToken', value: 'admin-token' }] }] },
    },
  });
  const config = mergeConfig(DEFAULT_CONFIG, {
    capabilities: { 'real-api': { enabled: true, apiBaseUrlEnv: 'API_BASE', auth: { tokenEnv: 'API_TOKEN' }, roles: { admin: { storageState: 'auth/admin.json', storageKey: 'accessToken' } } } },
  });
  const run = argv => runApi({ config, argv, env: { API_TOKEN: 'user-secret' }, cwd: project.root, now: () => '2026-12-14T00:00:00Z' });
  try {
    let result = await run(['get', '/orders?page=1', '--fields', 'id,owner.name']);
    assert.equal(result.code, 0, result.lines.join('\n'));
    assert.equal(result.lines[0], 'HTTP 200 GET /api/orders?page=1');
    assert.deepEqual(JSON.parse(result.lines[1]), { data: [{ id: 1, 'owner.name': 'A' }] });
    assert.equal(seen[0].auth, 'Bearer user-secret');

    result = await run(['get', 'orders']);
    assert.match(result.lines[1], /\[redacted\]/);
    assert.doesNotMatch(result.lines.join('\n'), /user-secret|eyJhbGci/);
    result = await run(['get', 'orders', '--max', '10']);
    assert.match(result.lines[1], /more chars; --fields or --max/);

    result = await run(['get', 'orders', '--role', 'admin']);
    assert.equal(seen.at(-1).auth, 'Bearer admin-token');
    assert.equal((await run(['get', 'missing'])).code, 1);

    const before = seen.length;
    result = await run(['req', 'POST', 'orders', '{"total":10.17}', '--key', 'PROJ-1', '--approved', 'delete everything']);
    assert.equal(result.code, 3);
    assert.match(result.lines[0], /REFUSED POST orders: "delete everything" is not in state\.approvedMutations/);
    result = await run(['req', 'DELETE', 'orders/1']);
    assert.equal(result.code, 2);
    assert.equal(seen.length, before);

    result = await run(['req', 'post', 'orders', '{"total":10.17}', '--key', 'PROJ-1', '--approved', 'create order for demo']);
    assert.equal(result.code, 0, result.lines.join('\n'));
    assert.equal(seen.at(-1).body, '{"total":10.17}');
    assert.match(result.lines.at(-1), /WRITE LOGGED create order for demo/);
    assert.deepEqual(JSON.parse(project.read('.delivery/proj-1/logs/real-api-writes.jsonl')), { at: '2026-12-14T00:00:00Z', method: 'POST', path: '/api/orders', status: 201, label: 'create order for demo', role: null });
    assert.equal((await run(['req', 'POST', 'orders', 'not json', '--key', 'PROJ-1', '--approved', 'create order for demo'])).code, 2);

    assert.match((await runApi({ config, argv: ['get', 'x'], env: {}, cwd: project.root })).lines[0], /NO TOKEN: no token \(env API_TOKEN\)/);
    assert.match((await run(['get', 'x', '--role', 'viewer'])).lines[0], /unknown role viewer; roles: admin/);
    assert.equal((await run(['list'])).code, 2);
    assert.match((await runApi({ config: DEFAULT_CONFIG, argv: ['get', 'x'], cwd: project.root })).lines[0], /capability real-api is off/);
    const noUrl = mergeConfig(DEFAULT_CONFIG, { capabilities: { 'real-api': { enabled: true } } });
    assert.match((await runApi({ config: noUrl, argv: ['get', 'x'], env: {}, cwd: project.root })).lines[0], /no API base URL/);
  } finally {
    server.close();
    project.cleanup();
  }
});

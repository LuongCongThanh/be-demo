import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Replaces fetch before the script loads, so no test reaches Postman. Records every request.
const FAKE_FETCH = `
import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
  appendFileSync('requests.jsonl', JSON.stringify({ method, url, key: headers['X-Api-Key'], body: body && JSON.parse(body) }) + '\\n');
  const fail = process.env.FAIL === method + ' ' + new URL(url).pathname;
  if (fail) return new Response('refused', { status: 500 });
  if (url.endsWith('/docs-json')) return Response.json({ openapi: '3.0.0' });
  if (method === 'POST') return Response.json({ collections: [{ uid: 'temp-1' }] });
  if (method === 'GET') return Response.json({ collection: { info: { _postman_id: 'temp-1', uid: 'temp-1', name: 'API' }, item: [1] } });
  return Response.json({});
};
`;

describe('sync-postman-collection.ts', () => {
  let cwd: string;
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'postman-sync-'));
    writeFileSync(join(cwd, 'fake-fetch.mjs'), FAKE_FETCH);
    writeFileSync(join(cwd, 'requests.jsonl'), '');
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  const run = (env: Record<string, string> = {}) => {
    const result = spawnSync(
      process.execPath,
      ['--import', pathToFileURL(join(cwd, 'fake-fetch.mjs')).href, join(import.meta.dirname, 'sync-postman-collection.ts')],
      {
        cwd,
        encoding: 'utf8',
        env: {
          ...process.env,
          OPENAPI_URL: 'http://localhost:8080/docs-json',
          POSTMAN_API_KEY: 'key',
          POSTMAN_COLLECTION_ID: 'team-1',
          POSTMAN_WORKSPACE_ID: '',
          ...env,
        },
      },
    );
    const requests = readFileSync(join(cwd, 'requests.jsonl'), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { method: string; url: string; key?: string; body?: unknown });
    return { ...result, requests, calls: requests.map(({ method, url }) => `${method} ${new URL(url).pathname}`) };
  };
  const SPEC = 'GET /docs-json';
  const IMPORT = 'POST /import/openapi';
  const READ_TEMP = 'GET /collections/temp-1';
  const REPLACE = 'PUT /collections/team-1';
  const DELETE_TEMP = 'DELETE /collections/temp-1';

  it('replaces the team collection, keeps its id and deletes only the temporary one', () => {
    const { status, calls, requests } = run();
    expect(status).toBe(0);
    expect(calls).toEqual([SPEC, IMPORT, READ_TEMP, REPLACE, DELETE_TEMP]);
    expect(requests[3].body).toEqual({ collection: { info: { name: 'API' }, item: [1] } });
  });

  it('sends the API key to Postman only', () => {
    expect(run().requests.map(({ key }) => key)).toEqual([undefined, 'key', 'key', 'key', 'key']);
  });

  it('creates the temporary collection in POSTMAN_WORKSPACE_ID when it is set', () => {
    const importUrl = (env?: Record<string, string>) => run(env).requests[1].url;
    expect(importUrl()).toBe('https://api.getpostman.com/import/openapi');
    writeFileSync(join(cwd, 'requests.jsonl'), '');
    expect(importUrl({ POSTMAN_WORKSPACE_ID: 'a b' })).toBe('https://api.getpostman.com/import/openapi?workspace=a%20b');
  });

  it.each([READ_TEMP, REPLACE])('deletes the temporary collection and fails when %s fails', (FAIL) => {
    const { status, calls } = run({ FAIL });
    expect(status).toBe(1);
    expect(calls.at(-1)).toBe(DELETE_TEMP);
  });

  it('changes nothing in Postman when the app does not serve the contract', () => {
    expect(run({ FAIL: SPEC })).toMatchObject({ status: 1, calls: [SPEC] });
  });

  it.each(['POSTMAN_API_KEY', 'POSTMAN_COLLECTION_ID'])('sends nothing when %s is missing', (name) => {
    expect(run({ [name]: '' })).toMatchObject({ status: 1, calls: [] });
  });
});

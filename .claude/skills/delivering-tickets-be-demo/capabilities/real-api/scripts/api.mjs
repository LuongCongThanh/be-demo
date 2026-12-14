// Compact client for the shared environment's API, run from the project root:
//   node <skill>/capabilities/real-api/scripts/api.mjs get <path> [--role <name>] [--fields a,b.c] [--max 3000]
//   node <skill>/capabilities/real-api/scripts/api.mjs req <METHOD> <path> ['<json body>'] [--role <name>] --key <KEY> --approved "<label>"
// Any method other than GET / HEAD is refused unless "<label>" is in state.approvedMutations (approved at G1); each
// write is appended to .delivery/<key>/logs/real-api-writes.jsonl. Base URL and token come from the environment
// (process env, then .env.local, then .env) or a Playwright storage-state file; the token is never printed.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SECRET_PATTERNS } from '../../../scripts/check-state.mjs';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { loadConfig, logsDir } from '../../../scripts/lib/config.mjs';
import { isMain } from '../../../scripts/lib/main.mjs';
import { readState } from '../../../scripts/lib/state-io.mjs';

const READ_METHODS = new Set(['GET', 'HEAD']);

export function parseDotenv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    let value = match[2];
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    values[match[1]] = value;
  }
  return values;
}

export function loadEnv({ cwd, env = process.env, files = ['.env.local', '.env'] }) {
  const merged = {};
  for (const file of [...files].reverse()) {
    const full = path.join(cwd, file);
    if (existsSync(full)) Object.assign(merged, parseDotenv(readFileSync(full, 'utf8')));
  }
  return { ...merged, ...env };
}

// Playwright storage state: a localStorage entry or a cookie named `storageKey`; a JSON value is searched for `token`-like fields.
export function tokenFromStorageState(state, storageKey) {
  const fromValue = value => {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object') return parsed.accessToken ?? parsed.access_token ?? parsed.token ?? null;
    } catch {
      return value;
    }
    return value;
  };
  for (const origin of state.origins ?? []) {
    const item = (origin.localStorage ?? []).find(entry => entry.name === storageKey);
    if (item) return fromValue(item.value);
  }
  const cookie = (state.cookies ?? []).find(entry => entry.name === storageKey);
  return cookie ? fromValue(cookie.value) : null;
}

export function resolveAuth({ options, role, env, cwd }) {
  if (role && !options.roles?.[role]) return { error: `unknown role ${role}; roles: ${Object.keys(options.roles ?? {}).join(', ') || 'none'}` };
  // why: a role names its own token source; the default tokenEnv must not win over a role's storage state.
  const { tokenEnv, storageState, storageKey, ...shared } = options.auth ?? {};
  const source = role ? options.roles[role] : { tokenEnv, storageState, storageKey };
  const auth = { header: 'Authorization', scheme: 'Bearer', ...shared, ...source };
  let token = auth.tokenEnv ? env[auth.tokenEnv] : null;
  if (!token && auth.storageState) {
    const file = path.join(cwd, auth.storageState);
    if (existsSync(file)) token = tokenFromStorageState(JSON.parse(readFileSync(file, 'utf8')), auth.storageKey ?? 'token');
  }
  if (!token) return { headers: {}, missing: auth.tokenEnv || auth.storageState ? `no token (${[auth.tokenEnv && `env ${auth.tokenEnv}`, auth.storageState].filter(Boolean).join(' or ')})` : null };
  return { headers: { [auth.header]: auth.scheme ? `${auth.scheme} ${token}` : token } };
}

export function pickFields(data, fields) {
  if (!fields.length) return data;
  const pick = item => Object.fromEntries(fields.map(field => [field, field.split('.').reduce((node, part) => node?.[part], item)]));
  if (Array.isArray(data)) return data.map(pick);
  if (Array.isArray(data?.data)) return { ...data, data: data.data.map(pick) };
  if (Array.isArray(data?.items)) return { ...data, items: data.items.map(pick) };
  return pick(data);
}

// why: a response can echo a token or a long signed URL; neither belongs in an agent's context or in committed logs.
export function redact(text) {
  let out = text.replaceAll(/(https?:\/\/[^\s"']+?)\?[^\s"']{60,}/g, '$1?…');
  for (const pattern of SECRET_PATTERNS) out = out.replace(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`), '[redacted]');
  return out;
}

export async function runApi({ config, argv, env = process.env, cwd = process.cwd(), fetchImpl = fetch, now = () => new Date().toISOString() }) {
  const args = parseArgs(argv);
  const [command, ...rest] = args._;
  const usage = 'Usage: api.mjs get <path> | req <METHOD> <path> [json] --key <KEY> --approved "<label>" [--role r] [--fields a,b] [--max n]';
  if (!['get', 'req'].includes(command)) return { code: 2, lines: [usage] };
  const options = config.capabilities?.['real-api'] ?? {};
  if (options.enabled !== true) return { code: 2, lines: ['capability real-api is off'] };
  const allEnv = loadEnv({ cwd, env, files: options.envFiles });
  const baseUrl = options.apiBaseUrl ?? (options.apiBaseUrlEnv ? allEnv[options.apiBaseUrlEnv] : undefined);
  if (!baseUrl) return { code: 2, lines: [`no API base URL (capabilities.real-api.apiBaseUrl or env ${options.apiBaseUrlEnv ?? '<apiBaseUrlEnv>'})`] };

  const method = command === 'get' ? 'GET' : String(rest[0] ?? '').toUpperCase();
  const route = command === 'get' ? rest[0] : rest[1];
  const body = command === 'req' ? rest[2] : undefined;
  if (!method || !route) return { code: 2, lines: [usage] };

  if (!READ_METHODS.has(method)) {
    if (!args.key || !args.approved) return { code: 2, lines: [`REFUSED ${method}: a write needs --key <KEY> --approved "<label approved at G1>"`] };
    const { state } = readState(config, args.key, cwd);
    if (!(state?.approvedMutations ?? []).includes(args.approved)) return { code: 3, lines: [`REFUSED ${method} ${route}: "${args.approved}" is not in state.approvedMutations of ${args.key}`] };
  }

  const auth = resolveAuth({ options, role: args.role, env: allEnv, cwd });
  if (auth.error) return { code: 2, lines: [auth.error] };
  if (auth.missing) return { code: 2, lines: [`NO TOKEN: ${auth.missing}`] };
  const url = new URL(route.replace(/^\/?/, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  const headers = { Accept: 'application/json', ...auth.headers };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (body !== undefined) {
    try {
      JSON.parse(body);
    } catch {
      return { code: 2, lines: ['body must be JSON'] };
    }
  }
  const response = await fetchImpl(url, { method, headers, body });
  const text = await response.text();
  let shown = text;
  try {
    shown = JSON.stringify(pickFields(JSON.parse(text), (args.fields ?? '').split(',').map(field => field.trim()).filter(Boolean)), null, 2);
  } catch {
    shown = text;
  }
  const max = Number(args.max ?? 3000);
  shown = redact(shown);
  const lines = [`HTTP ${response.status} ${method} ${url.pathname}${url.search}`, shown.length > max ? `${shown.slice(0, max)}\n… (${shown.length - max} more chars; --fields or --max)` : shown];
  if (!READ_METHODS.has(method)) {
    const dir = path.join(cwd, logsDir(config, args.key));
    mkdirSync(dir, { recursive: true });
    appendFileSync(path.join(dir, 'real-api-writes.jsonl'), `${JSON.stringify({ at: now(), method, path: url.pathname, status: response.status, label: args.approved, role: args.role ?? null })}\n`);
    lines.push(`WRITE LOGGED ${args.approved}: record the created / changed record in state.devRecords (set-state.mjs --push)`);
  }
  return { code: response.ok ? 0 : 1, lines };
}

if (isMain(import.meta.url)) {
  const { code, lines } = await runApi({ config: loadConfig().config, argv: process.argv.slice(2) });
  for (const line of lines) (code === 2 ? console.error : console.log)(line);
  process.exit(code);
}

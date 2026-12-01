/**
 * Báo cáo operation của contract (`docs/openapi/openapi.json`) mà e2e chưa gọi tới.
 *
 *   npm run e2e:contract-report                     in Markdown ra stdout
 *   npm run e2e:contract-report -- --summary <file> ghi thêm vào file (CI: $GITHUB_STEP_SUMMARY)
 *   npm run e2e:contract-report -- --strict         thoát 1 khi còn operation chưa có happy path
 *
 * Nguồn: `.e2e-contract/operations.jsonl`, do `test/support/contract-operation-recorder.ts` ghi khi chạy `npm run test:e2e`.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const;

export interface ContractOperation {
  operationId: string;
  method: string;
  path: string;
  route: string;
  tag: string;
}

export interface RecordedCall {
  method: string;
  route: string;
  status: number;
}

export interface Coverage {
  total: number;
  happy: ContractOperation[];
  errorsOnly: ContractOperation[];
  missing: ContractOperation[];
}

interface OpenApiOperation {
  operationId?: string;
  tags?: string[];
}
type OpenApi = { paths: Record<string, Record<string, OpenApiOperation | unknown>> };

export function toExpressRoute(path: string): string {
  return path.replace(/\{([^}]+)\}/g, ':$1');
}

export function contractOperations(contract: OpenApi): ContractOperation[] {
  return Object.entries(contract.paths).flatMap(([path, item]) =>
    Object.entries(item)
      .filter(([method]) => (METHODS as readonly string[]).includes(method))
      .map(([method, op]) => {
        const operation = op as OpenApiOperation;
        return {
          operationId: operation.operationId ?? `${method} ${path}`,
          method,
          path,
          route: toExpressRoute(path),
          tag: operation.tags?.[0] ?? '',
        };
      }),
  );
}

export function coverage(contract: OpenApi, calls: RecordedCall[]): Coverage {
  const statuses = new Map<string, number[]>();
  for (const call of calls) {
    const key = `${call.method.toLowerCase()} ${call.route}`;
    statuses.set(key, [...(statuses.get(key) ?? []), call.status]);
  }
  const result: Coverage = { total: 0, happy: [], errorsOnly: [], missing: [] };
  for (const op of contractOperations(contract)) {
    result.total += 1;
    const seen = statuses.get(`${op.method} ${op.route}`);
    if (!seen) result.missing.push(op);
    else if (seen.some((status) => status < 400)) result.happy.push(op);
    else result.errorsOnly.push(op);
  }
  return result;
}

function table(ops: ContractOperation[]): string[] {
  if (ops.length === 0) return ['Không có.'];
  return [
    '| operationId | Method | Path | Tag |',
    '|---|---|---|---|',
    ...ops.map((op) => `| \`${op.operationId}\` | ${op.method.toUpperCase()} | \`${op.path}\` | ${op.tag} |`),
  ];
}

export function renderReport(result: Coverage): string {
  return [
    '## Operation của contract chưa có e2e',
    '',
    `### Chưa được gọi (${result.missing.length})`,
    '',
    ...table(result.missing),
    '',
    `### Chỉ có status ≥ 400 (${result.errorsOnly.length})`,
    '',
    ...table(result.errorsOnly),
    '',
    `${result.happy.length}/${result.total} operation có happy path.`,
    '',
  ].join('\n');
}

export function parseRecorded(text: string): RecordedCall[] {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as RecordedCall);
}

function main(args: string[]): void {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const recorded = join(root, '.e2e-contract/operations.jsonl');
  if (!existsSync(recorded)) {
    console.error('Không có .e2e-contract/operations.jsonl: chạy `npm run test:e2e` trước.');
    process.exit(1);
  }
  const contract = JSON.parse(readFileSync(join(root, 'docs/openapi/openapi.json'), 'utf8')) as OpenApi;
  const result = coverage(contract, parseRecorded(readFileSync(recorded, 'utf8')));
  const report = renderReport(result);
  process.stdout.write(report);
  const summary = args.indexOf('--summary');
  if (summary >= 0 && args[summary + 1]) appendFileSync(args[summary + 1], report);
  if (args.includes('--strict') && result.missing.length + result.errorsOnly.length > 0) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(process.argv.slice(2));

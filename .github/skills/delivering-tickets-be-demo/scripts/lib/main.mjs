import path from 'node:path';
import { fileURLToPath } from 'node:url';

// True when the module is the script node was started with, so a CLI module can also be imported by tests.
export const isMain = metaUrl => Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(metaUrl);

export const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function fail(message, code = 2) {
  console.error(message);
  process.exit(code);
}

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function files(root: string): string[] {
  if (!statSync(root).isDirectory()) return [];
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    if (name === 'node_modules' || name === '.git' || name === 'dist') return [];
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

export function checkSecrets(root = resolve('.')): string[] {
  const errors: string[] = [];
  let tracked: Set<string> | undefined;
  try {
    const output = execFileSync('git', ['ls-files', '--cached'], { cwd: root, encoding: 'utf8' });
    tracked = new Set(
      output
        .split(/\r?\n/)
        .filter(Boolean)
        .map((path) => path.replace(/\\/g, '/')),
    );
  } catch {
    tracked = undefined;
  }
  for (const file of files(root)) {
    const rel = relative(root, file).replace(/\\/g, '/');
    const name = basename(file);
    if (/^\.env(?:\.|$)/.test(name) && name !== '.env.example' && (tracked === undefined || tracked.has(rel))) {
      errors.push(`R3: environment file must not be committed: ${rel}`);
    }
    if (/(^|\/)(\.env(?:\.|$))/.test(rel) && name !== '.env.example') continue;
    const text = readFileSync(file, 'utf8');
    const secretPatterns = [
      /(?:AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36}|sk-[A-Za-z0-9]{20,})/,
      /AKIA[A-Z0-9]{16}/,
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    ];
    if (secretPatterns.some((pattern) => pattern.test(text))) {
      errors.push(`R3: possible real secret detected: ${rel}`);
    }
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const errors = checkSecrets();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log('Secret file and secret pattern checks passed.');
}

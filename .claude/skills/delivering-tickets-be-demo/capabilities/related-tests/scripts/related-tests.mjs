// Selects the tests that reach a changed file through imports (JS / TS family), and optionally runs them.
//   node <skill>/capabilities/related-tests/scripts/related-tests.mjs [--run] <file> ...
// Graph: every source file under capabilities.related-tests.roots (default ["src"]); aliases from its "aliases"
// ({ "@/*": "src/*" }) plus compilerOptions.paths of tsconfig.json / jsconfig.json. An internal import that cannot be
// resolved may hide a path, so it widens the selection to every test sharing the changed file's first
// `fallbackDepth` (default 2) path segments.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../scripts/lib/args.mjs';
import { fillCommand, isTestFile, loadConfig, posix } from '../../../scripts/lib/config.mjs';
import { importsOf, JS_SOURCE } from '../../../scripts/lib/imports.mjs';
import { fail, isMain } from '../../../scripts/lib/main.mjs';

const ASSET = /\.(css|scss|sass|less|styl|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|json|md|html)$/i;
const EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage']);

// why: tsconfig.json allows comments and trailing commas, which JSON.parse rejects.
export function readJsonc(file) {
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8')
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (match, string) => string ?? '')
    .replace(/,(\s*[}\]])/g, '$1');
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function aliasMap({ aliases = {}, cwd }) {
  const map = { ...aliases };
  for (const name of ['tsconfig.json', 'jsconfig.json']) {
    const options = readJsonc(path.join(cwd, name))?.compilerOptions;
    const baseUrl = options?.baseUrl ?? '.';
    for (const [alias, targets] of Object.entries(options?.paths ?? {})) {
      if (!(alias in map) && targets[0]) map[alias] = posix(path.join(baseUrl, targets[0]));
    }
  }
  return map;
}

// "@/*" → "src/*" and "@app" → "src/app" style aliases; returns the project-relative target or null.
export function applyAlias(specifier, aliases) {
  for (const [alias, target] of Object.entries(aliases)) {
    if (alias.endsWith('*')) {
      const prefix = alias.slice(0, -1);
      if (specifier.startsWith(prefix)) return target.replace('*', specifier.slice(prefix.length));
    } else if (specifier === alias || specifier.startsWith(`${alias}/`)) {
      return target + specifier.slice(alias.length);
    }
  }
  return null;
}

export function resolveImport(specifier, fromFile, { aliases, has }) {
  let base;
  if (specifier.startsWith('.')) base = posix(path.join(path.posix.dirname(fromFile), specifier));
  else base = applyAlias(specifier, aliases);
  if (base === null) return { internal: false };
  if (ASSET.test(specifier)) return { internal: false };
  const stripped = base.replace(/\.[cm]?js$/, '');
  const candidates = [base, ...EXTENSIONS.map(ext => `${stripped}${ext}`), ...EXTENSIONS.map(ext => `${base}/index${ext}`)];
  return { internal: true, file: candidates.find(has) ?? null };
}

export function selectFromGraph({ changedFiles, importsByFile, testFiles, uncertainFiles = [], fallbackDepth = 2 }) {
  const reverse = new Map();
  for (const [importer, imports] of importsByFile) {
    for (const imported of imports) {
      if (!reverse.has(imported)) reverse.set(imported, []);
      reverse.get(imported).push(importer);
    }
  }
  const impacted = new Set(changedFiles);
  const queue = [...changedFiles];
  while (queue.length) {
    for (const importer of reverse.get(queue.shift()) ?? []) {
      if (!impacted.has(importer)) {
        impacted.add(importer);
        queue.push(importer);
      }
    }
  }
  const reasons = new Map(testFiles.filter(file => impacted.has(file)).map(file => [file, changedFiles.includes(file) ? 'changed test' : 'imports a changed file']));
  const scope = file => file.split('/').slice(0, fallbackDepth).join('/');
  const uncertainScopes = new Set(uncertainFiles.map(scope));
  for (const changed of changedFiles) {
    if (!uncertainScopes.has(scope(changed))) continue;
    for (const test of testFiles) if (!reasons.has(test) && scope(test) === scope(changed)) reasons.set(test, 'fallback: unresolved import nearby');
  }
  const tests = [...reasons.keys()].sort();
  return { tests, reasons: tests.map(file => `${file}: ${reasons.get(file)}`), fallback: [...reasons.values()].some(reason => reason.startsWith('fallback')) };
}

function* walk(dir, cwd) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full, cwd);
    else if (JS_SOURCE.test(entry.name)) yield posix(path.relative(cwd, full));
  }
}

export function relatedTests({ config, files, cwd = process.cwd() }) {
  const options = config.capabilities?.['related-tests'] ?? {};
  const roots = options.roots ?? ['src'];
  const sources = [...new Set(roots.flatMap(root => [...walk(path.join(cwd, root), cwd)]))];
  const sourceSet = new Set(sources);
  const has = file => sourceSet.has(file) || (existsSync(path.join(cwd, file)) && statSync(path.join(cwd, file)).isFile() && JS_SOURCE.test(file));
  const aliases = aliasMap({ aliases: options.aliases, cwd });
  const importsByFile = new Map();
  const uncertain = [];
  for (const file of sources) {
    const imports = new Set();
    for (const item of importsOf(file, readFileSync(path.join(cwd, file), 'utf8'))) {
      const resolved = resolveImport(item.value, file, { aliases, has });
      if (resolved.file) imports.add(resolved.file);
      else if (resolved.internal) uncertain.push(file);
    }
    importsByFile.set(file, imports);
  }
  const changed = files.map(file => posix(file).replace(/^\.\//, ''));
  return selectFromGraph({
    changedFiles: changed,
    importsByFile,
    testFiles: [...new Set([...sources, ...changed])].filter(file => isTestFile(config, file) && existsSync(path.join(cwd, file))),
    uncertainFiles: [...new Set(uncertain)],
    fallbackDepth: options.fallbackDepth ?? 2,
  });
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), { booleans: ['run'] });
  const { exists, config } = loadConfig();
  if (!exists) fail('No delivery.config.json in this folder');
  if (args._.length === 0) fail('Usage: related-tests.mjs [--run] <file> ...');
  const selection = relatedTests({ config, files: args._ });
  console.log(`RELATED TESTS ${selection.tests.length}${selection.fallback ? ' (with fallback)' : ''}`);
  for (const reason of selection.reasons) console.log(`  ${reason}`);
  if (!args.run || selection.tests.length === 0) process.exit(0);
  if (!config.commands?.testFiles) fail('commands.testFiles is not configured');
  const run = spawnSync(fillCommand(config.commands.testFiles, { files: selection.tests }), { shell: true, stdio: 'inherit' });
  process.exit(run.status ?? 1);
}

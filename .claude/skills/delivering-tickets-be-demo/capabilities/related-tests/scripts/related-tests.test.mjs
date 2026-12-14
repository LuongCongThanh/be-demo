import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { aliasMap, applyAlias, readJsonc, resolveImport, selectFromGraph } from './related-tests.mjs';

const SCRIPT = '../capabilities/related-tests/scripts/related-tests.mjs';

test('applyAlias and resolveImport', () => {
  const aliases = { '@/*': 'src/*', '~lib': 'src/lib' };
  assert.equal(applyAlias('@/cart/a', aliases), 'src/cart/a');
  assert.equal(applyAlias('~lib/money', aliases), 'src/lib/money');
  assert.equal(applyAlias('~library', aliases), null);
  assert.equal(applyAlias('@tanstack/query', aliases), null);
  const files = new Set(['src/cart/a.ts', 'src/lib/index.ts', 'src/esm.ts']);
  const has = file => files.has(file);
  assert.deepEqual(resolveImport('./a', 'src/cart/b.ts', { aliases, has }), { internal: true, file: 'src/cart/a.ts' });
  assert.deepEqual(resolveImport('../lib', 'src/cart/b.ts', { aliases, has }), { internal: true, file: 'src/lib/index.ts' });
  assert.deepEqual(resolveImport('./esm.js', 'src/b.ts', { aliases, has }), { internal: true, file: 'src/esm.ts' });
  assert.deepEqual(resolveImport('./gone', 'src/b.ts', { aliases, has }), { internal: true, file: null });
  assert.deepEqual(resolveImport('./style.css', 'src/b.ts', { aliases, has }), { internal: false });
  assert.deepEqual(resolveImport('react', 'src/b.ts', { aliases, has }), { internal: false });
});

test('selectFromGraph follows importers and widens on unresolved imports nearby', () => {
  const importsByFile = new Map([
    ['src/a/x.ts', new Set(['src/lib/m.ts'])],
    ['src/a/x.test.ts', new Set(['src/a/x.ts'])],
    ['src/a/y.test.ts', new Set()],
    ['src/b/z.test.ts', new Set()],
  ]);
  const testFiles = ['src/a/x.test.ts', 'src/a/y.test.ts', 'src/b/z.test.ts'];
  assert.deepEqual(selectFromGraph({ changedFiles: ['src/lib/m.ts'], importsByFile, testFiles }), { tests: ['src/a/x.test.ts'], reasons: ['src/a/x.test.ts: imports a changed file'], fallback: false });
  const wide = selectFromGraph({ changedFiles: ['src/a/x.ts', 'src/b/z.test.ts'], importsByFile, testFiles, uncertainFiles: ['src/a/broken.ts'] });
  assert.deepEqual(wide.reasons, ['src/a/x.test.ts: imports a changed file', 'src/a/y.test.ts: fallback: unresolved import nearby', 'src/b/z.test.ts: changed test']);
  assert.equal(wide.fallback, true);
});

test('readJsonc and aliasMap read tsconfig paths with comments', () => {
  const project = makeProject({ git: false, files: { 'tsconfig.json': '{\n  // paths\n  "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"], }, /* x */ }\n}\n' } });
  try {
    assert.deepEqual(readJsonc(`${project.root}/tsconfig.json`).compilerOptions.paths, { '@/*': ['src/*'] });
    assert.equal(readJsonc(`${project.root}/missing.json`), null);
    assert.deepEqual(aliasMap({ aliases: { '~x': 'lib/x' }, cwd: project.root }), { '~x': 'lib/x', '@/*': 'src/*' });
  } finally {
    project.cleanup();
  }
});

test('related-tests CLI selects and runs the tests that reach a change', () => {
  const project = makeProject({
    config: { commands: { testFiles: 'node tools/echo.js {files}' }, capabilities: { 'related-tests': { enabled: true } } },
    files: {
      'tsconfig.json': '{ "compilerOptions": { "paths": { "@/*": ["src/*"] } } }',
      'tools/echo.js': "console.log('RAN ' + process.argv.slice(2).join(' '));\n",
      'src/lib/money.ts': 'export const round = (n: number) => n;\n',
      'src/cart/total.ts': "import { round } from '../lib/money';\nexport const total = round;\n",
      'src/cart/total.test.ts': "import { total } from './total';\n",
      'src/cart/extra.test.ts': "import { it } from 'vitest';\n",
      'src/cart/broken.ts': "import { x } from './missing';\n",
      'src/other/x.test.ts': "import { round } from '@/lib/money';\n",
    },
  });
  try {
    let result = runScript(project, SCRIPT, ['src/lib/money.ts']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /^RELATED TESTS 2$/m);
    assert.match(result.out, /src\/cart\/total\.test\.ts: imports a changed file/);
    assert.match(result.out, /src\/other\/x\.test\.ts: imports a changed file/);
    result = runScript(project, SCRIPT, ['--run', 'src/cart/total.ts']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /RELATED TESTS 2 \(with fallback\)/);
    assert.match(result.out, /RAN src\/cart\/extra\.test\.ts src\/cart\/total\.test\.ts/);
    assert.match(runScript(project, SCRIPT, ['--run', 'README.md']).out, /^RELATED TESTS 0$/m);
    assert.equal(runScript(project, SCRIPT).code, 2);
  } finally {
    project.cleanup();
  }
});

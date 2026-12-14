import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { errorFile, splitErrors } from './scoped-typecheck.mjs';

const SCRIPT = '../capabilities/scoped-typecheck/scripts/scoped-typecheck.mjs';

test('errorFile reads tsc, mypy, pyright and go formats', () => {
  const root = path.resolve('/project');
  assert.equal(errorFile('src/app/(group)/a.ts(3,5): error TS2322: bad'), 'src/app/(group)/a.ts');
  assert.equal(errorFile('app/m.py:4: error: Incompatible types'), 'app/m.py');
  assert.equal(errorFile(`  ${path.join(root, 'x', 'p.py')}:3:7 - error: nope`, root), 'x/p.py');
  assert.equal(errorFile('./pkg/a.go:12:3: undefined: x'), 'pkg/a.go');
  assert.equal(errorFile('pkg/a.go:12:3: warning: shadow'), null);
  assert.equal(errorFile('app/m.py:4: note: see here'), null);
  assert.equal(errorFile('Found 3 errors in 2 files.'), null);
});

test('splitErrors separates ticket errors from pre-existing ones', () => {
  const output = ['src/a.ts(1,1): error TS1: a', 'src/old.ts(2,2): error TS2: b', 'error: something went wrong', 'Found 2 errors in 2 files.', 'all good'].join('\n');
  assert.deepEqual(splitErrors(output, ['./src/a.ts']), { ticket: ['src/a.ts(1,1): error TS1: a'], elsewhere: ['src/old.ts(2,2): error TS2: b'], unparsed: 1 });
});

test('scoped-typecheck CLI', () => {
  const project = makeProject({
    config: { commands: { typecheck: 'node tools/tc.js' } },
    files: {
      'tools/tc.js': "console.log('src/a.ts(3,5): error TS2322: Type x');\nconsole.log('src/old.ts(1,1): error TS1: y');\nconsole.error('app/m.py:4: error: z');\nprocess.exit(2);\n",
      'tools/crash.js': "console.error('cannot read tsconfig');\nprocess.exit(2);\n",
      'src/a.ts': 'x',
    },
  });
  try {
    let result = runScript(project, SCRIPT, ['src/a.ts']);
    assert.equal(result.code, 1);
    assert.match(result.out, /^FAIL typecheck: src\/a\.ts\(3,5\): error TS2322: Type x$/m);
    assert.match(result.out, /TYPECHECK RED \(1 in changed files · 2 pre-existing elsewhere\)/);
    result = runScript(project, SCRIPT, ['src/z.ts']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /TYPECHECK OK \(0 in changed files · 3 pre-existing elsewhere\)/);
    result = runScript(project, SCRIPT, ['src/a.ts', '--command', 'node tools/crash.js']);
    assert.equal(result.code, 1);
    assert.match(result.out, /FAIL typecheck: cannot read tsconfig/);
    project.write('delivery.config.json', {});
    assert.match(runScript(project, SCRIPT, ['src/a.ts']).out, /no command/);
  } finally {
    project.cleanup();
  }
});

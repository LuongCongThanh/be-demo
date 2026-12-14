import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { checkFile, importsOf, isSourceFile, ruleProblems } from './boundary-rules.mjs';

const SCRIPT = '../capabilities/boundaries/scripts/check-boundaries.mjs';
const RULES = [
  { name: 'feature isolation', from: '^src/features/(?<f>[^/]+)/', forbid: ['^@features/(?!$<f>/)'] },
  { name: 'components use hooks', from: '/components/', except: [String.raw`\.test\.tsx$`], forbid: ['/api/'] },
];

test('importsOf reads JS and Python imports, skips comments, keeps line numbers', () => {
  const js = [
    "import React from 'react';",
    "import type { A } from './types';",
    "// import { gone } from '@features/old';",
    "/* import x from 'y'; */",
    "export * from '@features/cart/api';",
    "export { b } from './b';",
    "const c = require('c-lib');",
    "const d = await import('./lazy');",
    "import './side-effect.css';",
  ].join('\n');
  assert.deepEqual(importsOf('src/a.tsx', js), [
    { value: 'react', line: 1 }, { value: './types', line: 2 }, { value: '@features/cart/api', line: 5 },
    { value: './b', line: 6 }, { value: 'c-lib', line: 7 }, { value: './lazy', line: 8 }, { value: './side-effect.css', line: 9 },
  ]);
  assert.deepEqual(importsOf('app/x.py', 'import os\nfrom app.orders import service  # comment\n# import hidden\n').map(item => item.value), ['os', 'app.orders']);
  assert.deepEqual(importsOf('README.md', "import x from 'y'"), []);
  assert.equal(isSourceFile('a.vue'), true);
  assert.equal(isSourceFile('a.css'), false);
});

test('ruleProblems validates rules', () => {
  assert.deepEqual(ruleProblems(RULES), []);
  const problems = ruleProblems([{ name: 'bad', from: '(', forbid: [] }, { from: 'x' }]);
  assert.ok(problems.includes('bad: needs "from" and a non-empty "forbid" list'));
  assert.ok(problems.some(problem => problem.startsWith('bad: bad regex (')));
  assert.ok(problems.includes('rules[1]: needs "from" and a non-empty "forbid" list'));
});

test('checkFile substitutes named groups and honours except', () => {
  const source = "import { a } from '@features/cart/a';\nimport { b } from '@features/user/b';\nimport { c } from '../api/c.service';\n";
  assert.deepEqual(checkFile('src/features/cart/components/List.tsx', source, RULES), [
    'src/features/cart/components/List.tsx:2: feature isolation: must not import @features/user/b',
    'src/features/cart/components/List.tsx:3: components use hooks: must not import ../api/c.service',
  ]);
  assert.deepEqual(checkFile('src/features/cart/components/List.test.tsx', source, RULES), ['src/features/cart/components/List.test.tsx:2: feature isolation: must not import @features/user/b']);
  assert.deepEqual(checkFile('src/shared/x.ts', source, RULES), []);
});

test('check-boundaries CLI', () => {
  const project = makeProject({
    config: { capabilities: { boundaries: { enabled: true, rules: RULES } } },
    files: { 'src/features/cart/a.ts': "export const a = 1;\n" },
  });
  try {
    project.git('switch', '-q', '-c', 'feat/PROJ-1-x');
    project.write('src/features/cart/b.ts', "import { u } from '@features/user/u';\n");
    project.write('src/features/cart/ok.ts', "import { a } from '@features/cart/a';\n");
    project.write('notes.md', "import x from '@features/user/u'");
    let result = runScript(project, SCRIPT);
    assert.equal(result.code, 1);
    assert.match(result.out, /^FAIL boundaries: src\/features\/cart\/b\.ts:1: feature isolation: must not import @features\/user\/u$/m);
    assert.match(result.out, /BOUNDARIES RED/);
    result = runScript(project, SCRIPT, ['src/features/cart/ok.ts']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /BOUNDARIES OK \(1 files · 2 rules\)/);
    project.write('delivery.config.json', { capabilities: { boundaries: { enabled: true, rules: [{ from: '(', forbid: ['x'] }] } } });
    assert.match(runScript(project, SCRIPT).out, /FAIL rule: rules\[0\]: bad regex/);
    project.write('delivery.config.json', { capabilities: { boundaries: { enabled: true } } });
    assert.match(runScript(project, SCRIPT).out, /no capabilities\.boundaries\.rules/);
  } finally {
    project.cleanup();
  }
});

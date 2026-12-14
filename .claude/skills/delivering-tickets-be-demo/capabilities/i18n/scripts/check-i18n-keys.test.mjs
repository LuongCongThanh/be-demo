import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { flattenKeys, keyProblems, localeFiles } from './check-i18n-keys.mjs';

const SCRIPT = '../capabilities/i18n/scripts/check-i18n-keys.mjs';

test('flattenKeys walks nested objects and keeps leaves', () => {
  assert.deepEqual(flattenKeys({ a: { b: 'x', c: { d: '' } }, e: 1, f: ['y'] }), [['a.b', 'x'], ['a.c.d', ''], ['e', 1], ['f', ['y']]]);
  assert.deepEqual(flattenKeys(null), []);
});

test('keyProblems checks only the keys added since the base', () => {
  const current = {
    'en.json': new Map([['old', 'Old'], ['cart.total', 'Total'], ['cart.empty', ''], ['cart.count', 3]]),
    'fr.json': new Map([['cart.empty', 'Vide'], ['cart.count', '3']]),
  };
  const base = { 'en.json': new Set(['old']), 'fr.json': new Set() };
  assert.deepEqual(keyProblems({ current, base }), {
    added: 3,
    problems: ['cart.count: empty in en.json', 'cart.empty: empty in en.json', 'cart.total: missing in fr.json'],
  });
  assert.deepEqual(localeFiles({ localePaths: ['a.json'], capabilities: {} }), ['a.json']);
  assert.deepEqual(localeFiles({ localePaths: ['a.json'], capabilities: { i18n: { files: ['b.json'] } } }), ['b.json']);
});

test('check-i18n-keys CLI compares with the base branch', () => {
  const project = makeProject({
    config: { localePaths: ['lang/en.json', 'lang/fr.json'] },
    files: { 'lang/en.json': { home: { title: 'Home' }, legacy: 'Only EN' }, 'lang/fr.json': { home: { title: 'Accueil' } } },
  });
  try {
    project.git('switch', '-q', '-c', 'feat/PROJ-1-cart');
    let result = runScript(project, SCRIPT);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /I18N OK \(0 keys added since [0-9a-f]+ · 2 locale files\)/);

    project.write('lang/en.json', { home: { title: 'Home' }, legacy: 'Only EN', cart: { total: 'Total', empty: '' } });
    project.write('lang/fr.json', { home: { title: 'Accueil' }, cart: { empty: 'Vide' } });
    project.commitAll('PROJ-1: cart keys');
    result = runScript(project, SCRIPT);
    assert.equal(result.code, 1);
    assert.match(result.out, /^FAIL i18n: cart\.empty: empty in lang\/en\.json$/m);
    assert.match(result.out, /^FAIL i18n: cart\.total: missing in lang\/fr\.json$/m);
    assert.doesNotMatch(result.out, /legacy/);
    assert.match(result.out, /I18N RED/);

    assert.equal(runScript(project, SCRIPT, ['--since', 'HEAD']).code, 0);
    project.write('delivery.config.json', { localePaths: ['lang/en.po'] });
    assert.match(runScript(project, SCRIPT).out, /only JSON locale files/);
    project.write('delivery.config.json', {});
    assert.match(runScript(project, SCRIPT).out, /I18N RED: no locale files/);
  } finally {
    project.cleanup();
  }
});

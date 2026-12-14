import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CONFIG } from '../../../scripts/lib/config.mjs';
import { baseState, makeProject, runScript } from '../../../scripts/lib/test-helpers.mjs';
import { lineDiff, saveSnapshot } from './save-snapshot.mjs';

test('lineDiff shows removed and added lines, duplicates counted', () => {
  assert.deepEqual(lineDiff('a\nb\nb\nc', 'a\nb\nd\n\n'), { count: 3, lines: ['- b', '- c', '+ d'] });
  assert.deepEqual(lineDiff('same', 'same'), { count: 0, lines: [] });
  assert.equal(lineDiff('', Array.from({ length: 50 }, (_, index) => `l${index}`).join('\n'), 5).lines.length, 5);
});

test('saveSnapshot records a new document, then finds edits', () => {
  const project = makeProject({ files: { '.delivery/proj-1/state.json': baseState(), 'tmp/spec.md': '# Spec\r\n\r\nAC1: total   \r\n' } });
  const save = options => saveSnapshot({ config: DEFAULT_CONFIG, key: 'PROJ-1', name: 'spec', from: 'tmp/spec.md', cwd: project.root, now: () => '2026-12-14T00:00:00Z', ...options });
  try {
    let result = save({ kind: 'confluence', version: '7', url: 'https://wiki/x' });
    assert.equal(result.code, 0);
    assert.equal(result.lines[0], 'SNAPSHOT NEW spec');
    assert.equal(project.read('.delivery/proj-1/sources/spec.md'), '# Spec\n\nAC1: total\n');
    const entry = project.json('.delivery/proj-1/state.json').sources.spec;
    assert.deepEqual({ ...entry, sha256: 'x' }, { kind: 'confluence', url: 'https://wiki/x', version: '7', snapshot: '.delivery/proj-1/sources/spec.md', sha256: 'x', fetchedAt: '2026-12-14T00:00:00Z' });

    assert.deepEqual(save({ check: true }), { code: 0, lines: ['SNAPSHOT SAME spec (7)'] });
    project.write('tmp/spec.md', '# Spec\n\nAC1: total with VAT\n');
    result = save({ version: '8', check: true });
    assert.deepEqual(result, { code: 1, lines: ['SNAPSHOT CHANGED spec 7 -> 8 (2 lines)', '  - AC1: total', '  + AC1: total with VAT'] });
    assert.equal(project.read('.delivery/proj-1/sources/spec.md'), '# Spec\n\nAC1: total\n');
    result = save({ version: '8' });
    assert.equal(result.code, 0);
    assert.equal(project.json('.delivery/proj-1/state.json').sources.spec.kind, 'confluence');
    assert.equal(project.json('.delivery/proj-1/state.json').sources.spec.version, '8');

    assert.equal(save({ name: 'bad name' }).code, 2);
    assert.equal(save({ from: 'tmp/none.md' }).code, 2);
    assert.equal(saveSnapshot({ config: DEFAULT_CONFIG, key: 'PROJ-9', name: 'spec', from: 'tmp/spec.md', cwd: project.root }).code, 2);
  } finally {
    project.cleanup();
  }
});

test('save-snapshot CLI', () => {
  const project = makeProject({ files: { '.delivery/proj-1/state.json': baseState(), 'doc.md': 'text' } });
  try {
    const script = '../capabilities/doc-source/scripts/save-snapshot.mjs';
    const result = runScript(project, script, ['--key', 'PROJ-1', '--name', 'design', '--from', 'doc.md']);
    assert.equal(result.code, 0, result.out);
    assert.match(result.out, /SAVED \.delivery\/proj-1\/sources\/design\.md \(version [0-9a-f]{12}\)/);
    assert.match(runScript(project, script, ['--key', 'PROJ-1', '--name', 'design', '--from', 'doc.md', '--check']).out, /SNAPSHOT SAME design/);
    assert.equal(runScript(project, script, ['--key', 'PROJ-1']).code, 2);
  } finally {
    project.cleanup();
  }
});

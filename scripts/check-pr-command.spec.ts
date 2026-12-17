import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VALID_CHORE_BODY } from './spec-helpers.js';

// Runs the script the way an agent hook does: the payload on stdin, the decision on stdout and in the exit code.
describe('check-pr-command.mjs', () => {
  let cwd: string;
  beforeAll(() => {
    cwd = mkdtempSync(join(tmpdir(), 'pr-command-'));
    writeFileSync(join(cwd, 'good.md'), VALID_CHORE_BODY);
    writeFileSync(join(cwd, 'bad body.md'), 'no template here');
  });
  afterAll(() => rmSync(cwd, { recursive: true, force: true }));

  const send = (input: string) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'check-pr-command.mjs')], { cwd: tmpdir(), encoding: 'utf8', input });
  const run = (command: string) => send(JSON.stringify({ tool_input: { command }, cwd }));

  it.each([
    'gh pr merge 12 --squash',
    'cd repo && gh pr merge 12',
    'GH_PAGER= gh -R owner/repo pr merge 12',
    'gh api -X PUT repos/owner/repo/pulls/12/merge',
  ])('asks the user before: %s', (command) => {
    const { status, stdout } = run(command);
    expect(status).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask' } });
  });

  it.each([
    'gh pr create --title "chore: x" --body-file good.md',
    'gh pr edit 12 -F good.md',
    'gh pr edit 12 --add-label ci',
    'gh pr view 12',
    'gh api repos/owner/repo/pulls/12',
    'git commit -m "explain gh pr merge"',
    'echo "gh; pr create"',
    'git commit -F - <<EOF\nchore: x\n\ncheck the body of gh pr create and gh pr edit\nEOF',
    'echo run gh pr create later',
  ])('lets through without a question: %s', (command) => {
    expect(run(command)).toMatchObject({ status: 0, stdout: '', stderr: '' });
  });

  it.each([
    ['gh pr create --title "chore: x" --body-file "bad body.md"', /missing|required/i],
    ['gh pr create --title "fix: x" --body-file=good.md', /must match the title type/],
    ['gh pr create --title "chore: x" --body "text"', /--body-file/],
    ['gh pr create --fill', /--body-file/],
    ['gh pr edit 12 --body text', /--body-file/],
    ['gh pr create --body-file -', /stdin/],
    ['cd sub && gh pr create --body-file good.md', /not found: .*sub/],
    ['git push; gh pr create --body-file nowhere.md', /not found/],
    ['GH_PAGER= gh pr create --title "chore: x" --body "text"', /--body-file/],
    ['env GH_PAGER= gh pr edit 12 --body text', /--body-file/],
    ['command gh pr edit 12 --body text', /--body-file/],
    ['(cd sub && gh pr edit 12 --body text)', /--body-file/],
  ])('blocks: %s', (command, reason) => {
    expect(run(command)).toMatchObject({ status: 2, stdout: '', stderr: expect.stringMatching(reason) });
  });

  it('ignores a payload that is not a shell command', () => {
    for (const input of ['not json', '{}', JSON.stringify({ tool_input: { file_path: 'a.md' } })]) expect(send(input).status).toBe(0);
  });
});

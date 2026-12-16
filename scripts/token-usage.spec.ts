import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('token-usage.ts', () => {
  let home: string;
  let cwd: string;
  let transcripts: string;

  beforeEach(() => {
    home = realpathSync.native(mkdtempSync(join(tmpdir(), 'token-usage-')));
    cwd = join(home, 'repo');
    transcripts = join(home, '.claude/projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));
    mkdirSync(cwd);
    mkdirSync(transcripts, { recursive: true });
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  const message = (id: string, output: number, files: string[] = [], timestamp = '2026-01-02T00:00', tool = 'Write') =>
    JSON.stringify({
      type: 'assistant',
      timestamp,
      message: {
        id,
        usage: { output_tokens: output },
        content: files.map((file) => ({ type: 'tool_use', name: tool, input: { file_path: join(cwd, file) } })),
      },
    });
  const session = (path: string, ...lines: string[]) => {
    const file = join(transcripts, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, `${lines.join('\n')}\n`);
    return file;
  };
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'token-usage.ts'), ...args], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, HOME: home, USERPROFILE: home },
    });
  /** The output tokens of every row of the Markdown table. */
  const outputs = (...args: string[]) => {
    const { status, stdout, stderr } = run(...args, '--md');
    expect(stderr).toBe('');
    expect(status).toBe(0);
    return Object.fromEntries([...stdout.matchAll(/^\| ([\w/]+) \|.* ([\d,]+) \|$/gm)].map((row) => [row[1], Number(row[2].replace(',', ''))]));
  };

  it('sorts output tokens by the kind of file written, and splits a mixed message evenly', () => {
    session(
      'one.jsonl',
      message('a', 1000, ['src/modules/cart/cart.service.ts']),
      message('b', 200, ['src/modules/cart/cart.service.spec.ts']),
      message('c', 30, ['test/system/cart.ts']),
      message('d', 4, ['docs/README.md']),
      message('e', 500, ['package.json']),
      message('f', 60),
      message('g', 10, ['src/main.ts', 'README.md']),
    );
    expect(outputs('one')).toEqual({ code: 1005, test: 230, docs: 9, other: 500, 'explore/chat': 60, TOTAL: 1804 });
  });

  it('adds up every token column and the number of messages', () => {
    const usage = (id: string, scale: number) =>
      JSON.stringify({
        type: 'assistant',
        message: {
          id,
          usage: {
            input_tokens: scale,
            cache_creation_input_tokens: 2 * scale,
            cache_read_input_tokens: 3 * scale,
            output_tokens: 4 * scale,
          },
        },
      });
    session('one.jsonl', usage('a', 1), usage('b', 10));
    expect(run('one', '--md').stdout).toContain('| TOTAL | 2 | 11 | 22 | 33 | 44 |');
  });

  it.each(['Write', 'Edit', 'NotebookEdit'])('counts a file changed with %s, but not a file that was only read', (tool) => {
    session('one.jsonl', message('a', 5, ['src/a.ts'], undefined, tool), message('b', 7, ['src/a.ts'], undefined, 'Read'));
    expect(outputs('one')).toMatchObject({ code: 5, 'explore/chat': 7 });
  });

  it('counts a message streamed over several lines once, with its last usage', () => {
    session('one.jsonl', message('a', 1), message('a', 50, ['src/a.ts']), 'a half-written line');
    expect(outputs('one')).toMatchObject({ code: 50, TOTAL: 50 });
  });

  it('adds the subagents of the session and leaves out messages outside --since/--until', () => {
    session('one.jsonl', message('a', 1, [], '2026-01-01T00:00'), message('b', 20, [], '2026-01-02T00:00'));
    session('one/subagents/agent.jsonl', message('c', 300, [], '2026-01-02T12:00'), message('d', 4000, [], '2026-01-04T00:00'));
    expect(outputs('one').TOTAL).toBe(4321);
    expect(outputs('one', '--since', '2026-01-02T00:00', '--until', '2026-01-03T00:00').TOTAL).toBe(320);
  });

  it('finds a session by id prefix or as the latest one', () => {
    utimesSync(session('aaa-new.jsonl', message('a', 1)), 2_000, 2_000);
    utimesSync(session('aab-old.jsonl', message('b', 20)), 1_000, 1_000);
    expect(outputs('latest').TOTAL).toBe(1);
    expect(outputs('aab').TOTAL).toBe(20);
  });

  it.each([
    [[], /Cần ít nhất một sessionId/],
    [['zzz'], /Không tìm thấy session "zzz"/],
    [['aa'], /"aa" khớp nhiều session/],
    [['latest', '--since'], /--since cần một giá trị/],
    [['latest', '--json'], /Cờ không hỗ trợ: --json/],
  ])('fails with a message instead of printing zeros for %j', (args, error) => {
    session('aaa.jsonl', message('a', 1));
    session('aab.jsonl', message('b', 1));
    expect(run(...args)).toMatchObject({ status: 1, stdout: '', stderr: expect.stringMatching(error) });
  });
});

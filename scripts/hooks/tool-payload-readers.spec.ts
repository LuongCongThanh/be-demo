import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Contract for the two readers every blocking hook relies on. Each agent sends a
// different payload shape; a shape a reader does not understand either blocks
// every call (read-tool-command.js exits 2) or lets protected files through
// (read-tool-paths.js prints nothing). Every shape is tested with its arguments
// as an object and as the JSON-encoded string Copilot sends.

const readCommand = fileURLToPath(new URL('./read-tool-command.js', import.meta.url));
const readPaths = fileURLToPath(new URL('./read-tool-paths.js', import.meta.url));

function run(script: string, input: string) {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const runJson = (script: string, payload: unknown) => run(script, JSON.stringify(payload));

type ArgsForm = 'object' | 'string';
const ARGS_FORMS: ArgsForm[] = ['object', 'string'];
const encode = (form: ArgsForm, args: object) => (form === 'string' ? JSON.stringify(args) : args);

describe('read-tool-command.js', () => {
  const command = 'git status --short';

  describe.each(ARGS_FORMS)('Copilot arguments as %s', (form) => {
    it.each([
      ['toolArgs.command', { toolName: 'bash', toolArgs: encode(form, { command }) }],
      ['toolArgs.cmd', { toolName: 'bash', toolArgs: encode(form, { cmd: command }) }],
      ['toolCalls[].args.command', { toolCalls: [{ name: 'bash', args: encode(form, { command }) }] }],
      ['toolCalls[] with a capitalised tool name', { toolCalls: [{ name: 'Bash', args: encode(form, { command }) }] }],
    ])('reads %s', (_shape, payload) => {
      expect(runJson(readCommand, payload)).toEqual({ status: 0, stdout: command, stderr: '' });
    });

    it('joins several Bash calls so each one is checked', () => {
      const payload = {
        toolCalls: [
          { name: 'bash', args: encode(form, { command: 'git status' }) },
          { name: 'view', args: encode(form, { path: 'archive.md' }) },
          { name: 'bash', args: encode(form, { command: 'git push --force' }) },
        ],
      };
      expect(runJson(readCommand, payload)).toMatchObject({ status: 0, stdout: 'git status\n;\ngit push --force' });
    });

    it('fails closed when one Bash call in a batch has no command', () => {
      const payload = {
        toolCalls: [
          { name: 'bash', args: encode(form, { command: 'git status' }) },
          { name: 'bash', args: encode(form, { command: '   ' }) },
        ],
      };
      expect(runJson(readCommand, payload)).toMatchObject({
        status: 2,
        stdout: '',
        stderr: expect.stringContaining('A Bash tool call is missing its command'),
      });
    });

    it('skips a whitespace-only toolArgs.command and falls back to tool_input.command', () => {
      const payload = { toolArgs: encode(form, { command: '  ' }), tool_input: { command } };
      expect(runJson(readCommand, payload)).toMatchObject({ status: 0, stdout: command });
    });
  });

  it('reads the Claude-compatible tool_input.command', () => {
    expect(runJson(readCommand, { tool_name: 'Bash', tool_input: { command } })).toEqual({
      status: 0,
      stdout: command,
      stderr: '',
    });
  });

  it('prints the command exactly: quotes, newlines and non-ASCII text survive', () => {
    const tricky = 'gh pr create --title "fix: sửa lỗi" --body \'a\nb\' && echo $HOME';
    expect(runJson(readCommand, { toolArgs: JSON.stringify({ command: tricky }) })).toMatchObject({
      status: 0,
      stdout: tricky,
    });
  });

  it.each([
    ['empty stdin', '', 'Unable to parse the hook payload as JSON'],
    ['invalid JSON', '{not json', 'Unable to parse the hook payload as JSON'],
    ['a JSON array', '[]', 'The hook payload must be a JSON object'],
    ['JSON null', 'null', 'The hook payload must be a JSON object'],
    ['a JSON string', '"git status"', 'The hook payload must be a JSON object'],
    ['an object with no command', '{}', 'No Bash command was found'],
    ['malformed toolArgs JSON', JSON.stringify({ toolArgs: '{"command":' }), 'No Bash command was found'],
    ['toolArgs encoding a non-object', JSON.stringify({ toolArgs: '"git status"' }), 'No Bash command was found'],
    ['toolArgs encoding null', JSON.stringify({ toolArgs: 'null' }), 'No Bash command was found'],
    ['a non-string command', JSON.stringify({ toolArgs: { command: ['git', 'status'] } }), 'No Bash command was found'],
    ['a whitespace-only command', JSON.stringify({ tool_input: { command: ' \n ' } }), 'No Bash command was found'],
    ['only non-Bash tool calls', JSON.stringify({ toolCalls: [{ name: 'edit', args: '{"command":"git status"}' }] }), 'No Bash command was found'],
    [
      'a Bash call with malformed args JSON',
      JSON.stringify({ toolCalls: [{ name: 'bash', args: '{"command":' }] }),
      'A Bash tool call is missing its command',
    ],
  ])('fails closed (exit 2, nothing on stdout) for %s', (_case, input, message) => {
    expect(run(readCommand, input)).toMatchObject({
      status: 2,
      stdout: '',
      stderr: expect.stringContaining(message),
    });
  });
});

describe('read-tool-paths.js', () => {
  const lines = (stdout: string) => stdout.split('\n').filter(Boolean);

  describe.each(ARGS_FORMS)('Copilot arguments as %s', (form) => {
    it.each([
      ['toolArgs.filePath', { toolArgs: encode(form, { filePath: '.env' }) }],
      ['toolArgs.file_path', { toolArgs: encode(form, { file_path: '.env' }) }],
      ['toolArgs.path', { toolArgs: encode(form, { path: '.env' }) }],
      ['toolCalls[].args.filePath', { toolCalls: [{ name: 'edit', args: encode(form, { filePath: '.env' }) }] }],
      ['toolCalls[].args.path', { toolCalls: [{ name: 'create', args: encode(form, { path: '.env' }) }] }],
    ])('reads %s', (_shape, payload) => {
      expect(runJson(readPaths, payload)).toMatchObject({ status: 0, stdout: '.env\n' });
    });

    it('reads every file in a batch of tool calls', () => {
      const payload = {
        toolCalls: [
          { name: 'edit', args: encode(form, { filePath: 'src/main.ts' }) },
          { name: 'edit', args: encode(form, { path: '.git/config' }) },
        ],
      };
      expect(lines(runJson(readPaths, payload).stdout)).toEqual(['src/main.ts', '.git/config']);
    });

    it.each(['patch', 'input'])('reads files named in an apply_patch text under toolArgs.%s', (key) => {
      const patch = '*** Begin Patch\n*** Update File: src/main.ts\n@@\n-a\n+b\n*** End Patch';
      expect(lines(runJson(readPaths, { toolArgs: encode(form, { [key]: patch }) }).stdout)).toEqual(['src/main.ts']);
    });
  });

  it.each([
    ['tool_input.file_path (Claude)', { tool_input: { file_path: '.env' } }],
    ['tool_input.filePath (Copilot, Claude-compatible)', { tool_input: { filePath: '.env' } }],
    ['tool_input.path', { tool_input: { path: '.env' } }],
    ['tool_response.filePath (after the call)', { tool_response: { filePath: '.env' } }],
  ])('reads %s', (_shape, payload) => {
    expect(runJson(readPaths, payload)).toMatchObject({ status: 0, stdout: '.env\n' });
  });

  it('reads every Add, Update, Delete and Move target of a Codex apply_patch', () => {
    const patch = [
      '*** Begin Patch',
      '*** Add File: docs/new.md',
      '*** Update File: src/old.ts',
      '*** Move to: src/new.ts',
      '*** Delete File: .env',
      '*** End Patch',
    ].join('\n');
    expect(lines(runJson(readPaths, { tool_name: 'apply_patch', tool_input: { command: patch } }).stdout)).toEqual([
      'docs/new.md',
      'src/old.ts',
      'src/new.ts',
      '.env',
    ]);
  });

  it('prints each path once', () => {
    const payload = { tool_input: { file_path: '.env' }, tool_response: { filePath: '.env' } };
    expect(runJson(readPaths, payload).stdout).toBe('.env\n');
  });

  it('still reads other sources when toolArgs is malformed JSON', () => {
    const payload = { toolArgs: '{"filePath":', tool_input: { file_path: '.env' } };
    expect(runJson(readPaths, payload)).toMatchObject({ status: 0, stdout: '.env\n' });
  });

  it.each([
    ['a shell command', { tool_input: { command: 'git status' } }],
    ['blank paths', { tool_input: { file_path: '  ' }, toolArgs: '{"path":""}' }],
    ['an empty object', {}],
  ])('prints nothing for %s', (_case, payload) => {
    expect(runJson(readPaths, payload)).toEqual({ status: 0, stdout: '', stderr: '' });
  });
});

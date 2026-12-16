import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// Bằng MAX_TITLE_LENGTH của git-policy.mjs: nâng giới hạn thì test phải chứng minh message squash vẫn hợp lệ.
const MAX_TITLE_LENGTH = 90;

const root = join(import.meta.dirname, '..');
const lint = (message: string) => {
  const { status, stdout } = spawnSync(process.execPath, ['node_modules/@commitlint/cli/cli.js'], { cwd: root, encoding: 'utf8', input: message });
  return { status, stdout };
};
const titleOf = (length: number) => 'fix(scripts): '.padEnd(length, 'x');

/** Message GitHub tạo khi squash: thêm số PR vào tiêu đề PR và `* ` vào tiêu đề từng commit. */
const squashMessage = (prTitle: string, ...commits: string[]) => `${prTitle} (#12345)\n\n${commits.map((title) => `* ${title}`).join('\n\n')}\n`;

describe('commitlint.config.mjs', () => {
  it('accepts the squash commit of a pull request whose titles are as long as allowed', () => {
    const longest = titleOf(MAX_TITLE_LENGTH);
    expect(lint(longest)).toMatchObject({ status: 0 });
    expect(lint(squashMessage(longest, longest, longest))).toMatchObject({ status: 0 });
  });

  it('rejects a title over the limit before it is squashed, with or without a PR number', () => {
    const tooLong = titleOf(MAX_TITLE_LENGTH + 1);
    for (const message of [tooLong, `${tooLong} (#1)`]) {
      expect(lint(message)).toMatchObject({ status: 1, stdout: expect.stringContaining(`tối đa ${MAX_TITLE_LENGTH} ký tự`) });
    }
  });

  it('rejects the commit title of PR #298 that turned dev red after the squash', () => {
    const title = 'fix(scripts): find write DTOs on Windows, private secret fields and source files in the token report';
    expect(lint(title).status).toBe(1);
  });
});

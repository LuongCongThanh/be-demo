'use strict';
// run-hook.cjs — run a repository hook script with a bash that can actually run it.
//
// Hook registrations call this through a `node -e` line, not a bash line, because
// each harness picks its own shell: Claude Code uses Git Bash, while Copilot in
// VS Code on Windows may use PowerShell or cmd, where bash syntax fails to parse
// and the tool call is denied as "hook errored". On Windows a bare `bash` can also
// resolve to WSL (C:\Windows\System32\bash.exe), which cannot see the Windows git
// repository, so this module looks for Git Bash explicitly.
//
// Exit codes follow the hook contract: the script's own code, or 2 (block) when
// no usable bash is found, so a broken setup fails closed.

const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { delimiter, dirname, join, resolve } = require('node:path');

function isWslLauncher(file, env) {
  const lower = file.toLowerCase();
  const systemRoot = (env.SystemRoot || env.SYSTEMROOT || 'C:\\Windows').toLowerCase();
  return lower.startsWith(systemRoot + '\\') || lower.includes('\\windowsapps\\');
}

function gitInstallRoots(env) {
  const roots = [];
  const execPath = spawnSync('git', ['--exec-path'], { encoding: 'utf8', env, windowsHide: true });
  // e.g. C:/Program Files/Git/mingw64/libexec/git-core → C:/Program Files/Git
  if (execPath.status === 0 && execPath.stdout.trim()) roots.push(resolve(execPath.stdout.trim(), '../../..'));
  for (const dir of (env.PATH || env.Path || '').split(delimiter)) {
    if (dir && existsSync(join(dir, 'git.exe'))) roots.push(resolve(dir, '..'));
  }
  for (const base of [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs')]) {
    if (base) roots.push(join(base, 'Git'));
  }
  return roots;
}

/** Return the bash executable to run hooks with, or null when none is usable. */
function resolveBash(env = process.env, platform = process.platform) {
  if (env.HOOK_BASH) return env.HOOK_BASH;
  if (platform !== 'win32') return 'bash';

  const candidates = [];
  for (const root of gitInstallRoots(env)) {
    candidates.push(join(root, 'bin', 'bash.exe'), join(root, 'usr', 'bin', 'bash.exe'));
  }
  for (const dir of (env.PATH || env.Path || '').split(delimiter)) {
    if (dir) candidates.push(join(dir, 'bash.exe'));
  }
  return candidates.find((file) => !isWslLauncher(file, env) && existsSync(file)) ?? null;
}

/** Run `<repo>/<scriptPath>` with stdin/stdout/stderr passed through, then exit with its code. */
function runHook(scriptPath) {
  const repoRoot = dirname(dirname(__dirname));
  const bash = resolveBash();
  if (!bash) {
    process.stderr.write(
      'Blocked: Git Bash was not found, so repository hooks cannot run. Install Git for Windows or set HOOK_BASH to its bash.exe.\n',
    );
    process.exit(2);
  }
  // resolve, not join: a script on another Windows drive has an absolute path.
  const result = spawnSync(bash, [resolve(repoRoot, scriptPath)], { stdio: 'inherit', windowsHide: true });
  if (result.error) {
    process.stderr.write(`Blocked: could not start ${bash}: ${result.error.message}\n`);
    process.exit(2);
  }
  // 0 allows and 2 blocks with the script's own message. Any other end is a crash,
  // which some harnesses report only as "hook errored": name the script and how it ended.
  if (result.status !== 0 && result.status !== 2) {
    const how = result.signal ? `signal ${result.signal}` : `exit code ${result.status}`;
    process.stderr.write(`Hook ${scriptPath} failed with ${how} (bash: ${bash}); its stderr, if any, is above.\n`);
  }
  process.exit(result.status ?? 1);
}

module.exports = runHook;
module.exports.runHook = runHook;
module.exports.resolveBash = resolveBash;

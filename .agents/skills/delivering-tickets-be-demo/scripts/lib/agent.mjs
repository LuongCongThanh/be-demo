// Detects which coding agent runs the scripts, so start-run can name its adapter.
export const AGENTS = ['claude', 'codex', 'copilot'];

export function detectAgent(env = process.env) {
  if (env.DT_AGENT && AGENTS.includes(env.DT_AGENT)) return env.DT_AGENT;
  if (env.CLAUDECODE || env.CLAUDE_CODE_SESSION_ID || env.CLAUDE_CODE_ENTRYPOINT) return 'claude';
  if (Object.keys(env).some(name => name.startsWith('CODEX_'))) return 'codex';
  if (Object.keys(env).some(name => name.startsWith('COPILOT_') || name.startsWith('GITHUB_COPILOT'))) return 'copilot';
  return 'unknown';
}

export function sessionId(env = process.env) {
  return env.DT_SESSION_ID || env.CLAUDE_CODE_SESSION_ID || env.CODEX_SESSION_ID || env.COPILOT_SESSION_ID || null;
}

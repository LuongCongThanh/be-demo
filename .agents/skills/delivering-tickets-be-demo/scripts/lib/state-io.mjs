// Reads and atomically writes a ticket's state.json.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { statePath } from './config.mjs';

export function readState(config, key, cwd = process.cwd()) {
  const file = path.join(cwd, statePath(config, key));
  if (!existsSync(file)) return { file, state: null };
  return { file, state: JSON.parse(readFileSync(file, 'utf8')) };
}

export function writeJsonAtomic(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temporary, file);
}

// why: a session id lets a later retro tie problems to the session that met them; agents without one record none.
export function markSession(state, { id, agent }, at) {
  if (!id) return state;
  const sessions = state.sessions ?? [];
  if (sessions.some(session => session.id === id)) return state;
  return { ...state, sessions: [...sessions, { id, agent, since: at }] };
}

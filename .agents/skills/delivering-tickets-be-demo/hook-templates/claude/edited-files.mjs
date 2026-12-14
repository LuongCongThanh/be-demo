// The list of files an agent session edited, kept in the OS temp folder (never in the repo).
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const fileOf = session => path.join(os.tmpdir(), `delivery-edits-${String(session ?? 'none').replace(/[^\w-]/g, '_')}.json`);

export function readEdited(session) {
  try {
    return existsSync(fileOf(session)) ? JSON.parse(readFileSync(fileOf(session), 'utf8')) : [];
  } catch {
    return [];
  }
}

export function addEdited(session, file) {
  const files = readEdited(session);
  if (!files.includes(file)) writeFileSync(fileOf(session), JSON.stringify([...files, file]));
}

export const clearEdited = session => rmSync(fileOf(session), { force: true });

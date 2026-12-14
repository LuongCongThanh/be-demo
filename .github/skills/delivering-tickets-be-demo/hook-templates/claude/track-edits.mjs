// Claude Code PostToolUse (Edit|Write|MultiEdit): remembers the files the agent edited in this session, so
// verify-on-stop.mjs checks only the agent's own changes. Copied by install-hooks.mjs; the project owns this copy.
import { readFileSync } from 'node:fs';
import { addEdited } from './edited-files.mjs';

const input = JSON.parse(readFileSync(0, 'utf8'));
const file = input.tool_input?.file_path;
if (file) addEdited(input.session_id, file);

// commit-msg: the subject follows git.commitFormat and the message names no AI tool. Usage: node commit-msg.mjs <msg-file>
import { readFileSync } from 'node:fs';
import { commitMessageProblems, loadRules, report } from './rules.mjs';

report('commit-msg', commitMessageProblems(readFileSync(process.argv[2], 'utf8'), loadRules()));

# Guards run as git hooks; agent hooks are extras

The guards that must hold (branch and commit conventions, no force push, no focused or skipped tests, no secrets staged) run as git hooks (`pre-commit`, `commit-msg`, `pre-push`), installed through the project's hook manager or `.git/hooks`. Agent-native hooks differ per agent (stable in Claude Code, experimental in Codex, undocumented in Copilot), so a guard that lived only there would hold for one agent and not the others, and never for a person.

## Consequences

- Agent-native hooks carry only conveniences (verify on stop, edit tracking) and may be missing without weakening a guard.
- A project's existing hooks are compared with the skill's before anything is merged, and the user approves the merge.

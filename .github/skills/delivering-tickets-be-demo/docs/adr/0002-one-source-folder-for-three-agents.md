# One source folder for Claude Code, Codex and Copilot

The skill lives in one git repository at `~/.agents/skills/delivering-tickets/`, which Codex and Copilot read directly; `install.mjs` adds a junction (symlink) at `~/.claude/skills/delivering-tickets` for Claude Code. A plugin marketplace (as `mattpocock/skills` does) would avoid the junction and update itself, but every retro edit to the skill would then need a commit, a push and an update before any agent sees it.

## Consequences

- The repository keeps the plugin layout, so moving to a marketplace later is a packaging change, not a restructure.
- Copilot's local sessions in VS Code read both `~/.claude/skills` and `~/.agents/skills` and may list the skill twice.

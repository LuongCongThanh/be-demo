# Agent adapter — GitHub Copilot (CLI and VS Code agent mode)

| Neutral action | In Copilot |
| --- | --- |
| Invoke this skill | "Use the /delivering-tickets skill for <KEY>" (CLI: `/skills list` shows it); in VS Code agent mode, name the skill in the prompt |
| Invoke a companion skill | "Use the /<name> skill …" (the `npx skills` copy in `~/.agents/skills/`), or read its `SKILL.md` and follow it |
| Ask the user (gate, *needs user*) | no question tool: one message with numbered questions `Q1`, `Q2` …, each with options and `➡️` a recommended answer; stop and wait. The gate is answered only when every question has an answer |
| Hand work to a sub-agent | a custom agent when the project defines one (`.github/agents/`); otherwise do the work in the main session and print the clear point after it |
| Continue a sub-agent | not available: a new one resumes from `state.json` and the files it names |
| List running sub-agents | not available: ask the user whether another session holds the slice |
| Run a long command | run it with output to `.delivery/<key>/logs/<name>.log`, then read the summary |
| Load MCP tools | MCP servers from the Copilot settings; a missing server → ask the user to enable it |
| Clear context | the user starts a new chat, then names the skill and `<KEY>` again |
| Memory for *how to work* corrections | `.github/copilot-instructions.md` only when the user approves the line |

Agent hooks: none relied on; guards run as git hooks (ADR 0003). Instruction files: `AGENTS.md` and `.github/copilot-instructions.md`. VS Code local sessions also read `~/.claude/skills/` and `~/.agents/skills/` and may list this skill twice: either copy works, both point to the same folder.

# Agent adapter — Claude Code

| Neutral action | In Claude Code |
| --- | --- |
| Invoke this skill | `/delivering-tickets <args>` |
| Invoke a companion skill | the Skill tool with `<name>` (the `npx skills` copy in `~/.claude/skills/`); `mattpocock-skills:<name>` only on a machine that still has the plugin |
| Ask the user (gate, *needs user*) | `AskUserQuestion`: ≤ 4 questions per call, 2–4 options each, recommended option first; more points → a second call |
| Hand work to a sub-agent | the Agent tool, `subagent_type: "general-purpose"` (code map: `Explore`), `model` unset |
| Continue a sub-agent | `SendMessage` to its id (load it with `ToolSearch "select:SendMessage"`); never respawn |
| List running sub-agents | `ListAgents` |
| Run a long command | the shell tool with `run_in_background`, then wait for its notification |
| Load MCP tools | `ToolSearch "select:<tool>,<tool>"` in one call; a missing server → ask the user to run `/mcp` → Reconnect |
| Clear context | the user runs `/clear`, then `/delivering-tickets <KEY>` |
| Memory for *how to work* corrections | the auto-memory directory |

Agent hooks: `.claude/settings.json` (`PreToolUse`, `PostToolUse`, `Stop`), installed by `install-hooks.mjs --agent-hooks claude`. Instruction file: `CLAUDE.md`.

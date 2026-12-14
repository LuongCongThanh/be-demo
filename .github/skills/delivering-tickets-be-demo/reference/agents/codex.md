# Agent adapter — Codex

| Neutral action | In Codex |
| --- | --- |
| Invoke this skill | `$delivering-tickets <args>`, or pick it from `/skills` |
| Invoke a companion skill | `$<name>` (the `npx skills` copy in `~/.agents/skills/`), or read its `SKILL.md` and follow it when explicit invocation is not available mid-task |
| Ask the user (gate, *needs user*) | no question tool: one message with numbered questions `Q1`, `Q2` …, each with options and `➡️` a recommended answer; stop the turn and wait. The gate is answered only when every question has an answer |
| Hand work to a sub-agent | a Codex subagent when the project or user defines one (`.codex/agents/*.toml`) and the session allows it; otherwise do the work in the main session and print the clear point after it |
| Continue a sub-agent | not available: a new subagent resumes from `state.json` and the files it names |
| List running sub-agents | not available: ask the user whether another session holds the slice |
| Run a long command | run it with output to `.delivery/<key>/logs/<name>.log`, then read the summary |
| Load MCP tools | MCP servers from `~/.codex/config.toml`; a missing server → ask the user to add or restart it |
| Clear context | the user starts a new session (or `/new`), then `$delivering-tickets <KEY>` |
| Memory for *how to work* corrections | `AGENTS.md` only when the user approves the line |

Agent hooks: none installed. `.codex/hooks.json` is experimental, so `install-hooks.mjs --agent-hooks codex` prints `SKIP`; guards run as git hooks (ADR 0003), and the slice / verify checks run through `slice-gate.mjs`. Instruction file: `AGENTS.md`.

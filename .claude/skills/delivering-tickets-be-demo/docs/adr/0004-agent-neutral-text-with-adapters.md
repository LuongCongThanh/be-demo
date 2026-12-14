# Agent-neutral skill text with one adapter per agent

`SKILL.md` and the phase files name neutral actions (ask the user, hand work to a sub-agent, run a command); `reference/agents/<agent>.md` maps them to each agent's real tools, and `start-run` names the adapter to read. Writing for Claude Code's tools and translating later would leave Codex and Copilot reading instructions for tools they do not have.

## Consequences

- An agent without sub-agents runs that work in the main session with a clear point after each slice.
- An agent without a question tool asks a gate as numbered questions in a message; the gate is answered only when every question has an answer.

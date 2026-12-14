# Ticket sources — reading and version checks

The rule lives in SKILL.md → *Source check*; this file holds the calls. A version check reads metadata only: a body costs 20–35 KB that stays in context, a version under 1 KB.

## Sources

| `kind` | Read (phase 1, respec) | Version check (every run, before commit) | Tool |
| --- | --- | --- | --- |
| `jira` | issue fields: summary, type, description, status, sub-tasks, links | the issue's `updated` field only (no comments, no changelog); each sub-task the same | Atlassian MCP (load its tools the way the agent adapter says) |
| `github` | `gh issue view <n> --json title,body,labels,state,url,updatedAt` | `gh issue view <n> --json updatedAt` | `gh` CLI |
| `markdown` | the file or pasted text | sha256 of the file's content; pasted text has no remote: no check | — |
| `confluence` | the page body as Markdown, with its version | the page's version number | Atlassian MCP (capability `doc-source:confluence`) |
| `notion`, `gdocs` | the document through its MCP | its last-edited time | capability `doc-source:<kind>` |
| `openapi` | the contract scoped to the ticket's endpoints | `scopedSha256` of the scoped contract | capability `api-contract` |

Store versions in ISO UTC (`2026-10-28T02:33:18Z`); convert a local time with a zone before comparing.

## When the tool is unavailable

An MCP server that is missing or timed out → ask the user to reconnect it (the agent adapter says how), then retry once. Still unavailable → one line ("Không kiểm tra được thay đổi của <source>: <error>") and ask: continue on the saved version, or wait. Before the commit, wait for that answer. The user may give a new version as a file.

## Noise

A newer `updated` is often noise. For Jira, confirm with the issue's changelog limited to `summary, description, attachment, issuelinks, subtasks` since the stored time; for GitHub, compare the body's sha256 with the snapshot's. No content change → store the new version and continue silently. Status, assignee, sprint, labels, time tracking and comments never trigger a respec.

---
name: delivering-tickets-be-demo
description: Deliver or resume one ticket end to end, spec through push, in any project (Jira, GitHub issue, or a markdown ticket). Use when the user names a ticket key, URL or file to work on ("làm ticket PROJ-260", "làm tiếp #45", "deliver docs/tickets/login.md"). A code review with no ticket to deliver is out of scope.
argument-hint: <ticket-url-or-key-or-file> [spec|plan|code|test-real|verify|review|ship|done] [--lite|--full] [--onboard]
version: 0.1.1
---

# delivering-tickets

One command drives a ticket through a closed loop. Each run reads the state, executes the next phase, and stops only at a gate, a blocker, a *needs user* item, or done. Terms: `GLOSSARY.md`.

`<skill>` = the folder holding this file. `<KEY>` = the ticket key (`PROJ-260`, `GH-45`, or the markdown file's slug); `<key>` = lower case. Every script runs from the project root: `node <skill>/scripts/<name>.mjs --key <KEY> …`.

## Start of every run

1. No `delivery.config.json` in the project root, or `--onboard` → `reference/onboarding.md` first, then come back here.
2. `node <skill>/scripts/start-run.mjs --key <KEY>`, alone. It checks the config, the companion skills, the state, the branch and the snapshot fingerprints, and prints the phase, `next`, the agent detected and the `READ <file>` lines. Its output stands in for reading `state.json`. `NO STATE` → phase 1.
3. Read every file it names after `READ`, one read per file: the agent adapter `reference/agents/<agent>.md` (how to ask, delegate and invoke skills with this agent), `reference/resume.md` when it says so, the phase file, and `reference/rules.md` (rules for all phases).
4. *Source check* (below), then start from `next`. A `[phase]` argument overrides `phase`, never an unanswered gate.

Messages to the user and ticket documents are written in the config's `language` (default `vi`); terms from `GLOSSARY.md`, ids, file names and commands stay as they are.

## Loop

```
1 spec (bug: 1-bug) → 2 plan → ⛔G1 → 3 code (slice S1 → S2 → …) → [test-real] → 4 verify → 5 review ─┬→ ⛔G2 → 6 ship → 7 done
                             ↑                                                       │
                             └──────────── code changed by review fixes ─────────────┘
any phase ──(external dependency blocks an AC)──→ blocked (reference/blocker.md)
any phase ──(ticket source changed)──→ respec ──⛔GΔ──→ reopened slices / phases
```

`test-real` exists only when the `real-api` capability is on (`capabilities/real-api/PHASE.md`).

| # | Phase | Read | Companion skill | Output |
| --- | --- | --- | --- | --- |
| 1 | spec | `phases/1-spec.md`; bug → `phases/1-bug.md` | `grilling` + `domain-modeling` for real gaps; `research` for outside facts; bug: `diagnosing-bugs` | `<KEY>-spec.md` |
| — | respec | `phases/respec.md` | `grilling` for new gaps | AC delta, impact map, ⛔GΔ |
| 2 | plan | `phases/2-plan.md` | `codebase-design` for a new module; `prototype` when G1 picks it | `<KEY>-plan.md` (lite: spec section 6), slices, ⛔G1 |
| 3 | code | `phases/3-code.md` | `tdd` | every slice green |
| — | test-real | `capabilities/real-api/PHASE.md` | `diagnosing-bugs` when red | real-API tests green or blocker |
| 4 | verify | `phases/4-verify.md` | — | final check, `evidence/<KEY>/` |
| 5 | review | `phases/5-review.md` | `code-review` | findings fixed or reported, ⛔G2 |
| 6 | ship | `phases/6-ship.md` | `pr` when the project ships through PRs | the ticket commit |
| 7 | done | `phases/7-done.md` | `writing-for-agents` | retro note, pushed, final report |

Companion skills come from `mattpocock-skills`; `reference/companion-skills.md` maps them and says what to do when one is missing.

## Mode

**lite** when all hold: ≤ 3 ACs; no new screen, route, user flow or endpoint; no data migration; no permanent write on a shared environment. Otherwise **full**. `--lite` / `--full` overrides. Phase 1 proposes the mode; G1 confirms it. Lite = spec (plan in section 6) + report, one slice, no sub-agents; gates and review still apply. Each phase file states its lite path.

## Capabilities

Optional modules listed in `reference/capabilities.md`, switched on in `delivery.config.json` → `capabilities` at onboarding. A phase step that names a capability runs only when it is on; a capability that is off is never read.

## State

`.delivery/<key>/state.json`, committed with the ticket (schema: `reference/state.md`; read it in phase 1 and whenever you write a field for the first time). Files are the memory; session context is temporary.

After phase 1 creates the state, every phase change goes through `node <skill>/scripts/transition-state.mjs --key <KEY> --to <phase> --next "<one action>" --reason "<criterion met / gate>"`. It rejects skipped phases, missing gates, open slices and a ship without a commit; never edit `phase` by hand. Other fields: `set-state.mjs`.

**Clear points** (the phase files say where): make sure state and docs hold every decision, then print the clear-point line in the user's language, e.g. `Đã lưu state (<phase>/<slice>). Có thể clear context rồi chạy lại delivering-tickets <KEY> để tiếp tục.` Keep working unless the user interrupts.

## Source check

At the start of every run and right before the commit, compare the remote version of each `state.sources` entry with the stored one, reading version metadata only (calls per source type: `reference/source-check.md`).

- Changed → `set-state.mjs --set respecFrom=<current phase>`, then `transition-state.mjs --to respec --next "fetch and diff changed sources" --reason "source version changed"`. Already in respec → keep `respecFrom`; respec takes the newer version in.
- Same → continue silently.

## Gates

A **gate** is the user's decision (G1, GΔ, G2); a **check** is a script that goes green or red. Each gate's content is defined in the phase that runs it (G1: phase 2, GΔ: respec, G2: phase 5). A gate has two parts:

1. **Summary message**: everything the phase lists for the gate, as compact tables, with a recommendation on each open point.
2. **Decisions**: only the points that need an answer, asked the way the agent adapter says (a question tool when the agent has one, otherwise numbered questions Q1, Q2 … each with a recommended answer). Group related points; recommended option first.

A gate is answered when every open point has an answer; store it before moving on (spec section 5 rows: `spec-decision.mjs`).

**Needs user** is a decision only the user can make outside a gate: a write to a shared environment not on the approved list, a blocker, a guard block you cannot fix in scope, a shared file outside the plan, a red test outside the ticket, the gaps of a bug before diagnosis. A sub-agent returns it in its *Needs user* line and stops; the main session asks at once. These are the only stops outside a gate.

## Sub-agents

The main session orchestrates. Work that reads many files or runs many turns goes to a sub-agent when the agent adapter says the agent has them; otherwise it runs in the main session with a clear point after it.

| Where | Sub-agent | Lite |
| --- | --- | --- |
| Phase 1: reading raw sources; code map | one each | same |
| Phase 1-bug: code map; diagnosis | one each | same |
| Phase 3, each slice | one per slice | main session |
| test-real + verify | one for both | main session |
| Phase 5: `code-review` axes | the two `code-review` spawns | same |
| Phase 5: fix loop, and work the user adds at G2 | one for every round, continued | same |

Gates, respec, docs, ship and done stay in the main session; done's retro note draws on what went wrong in this session.

- A sub-agent ends at "write state, return" (`reference/sub-agent.md`); whatever a phase file says after that point, the main session does.
- **Continue, never respawn**: answers and the next round go to the same sub-agent when the agent can message it.
- **Prompt = addresses**: key, slice or phase, mode, and the paths to read (`reference/sub-agent.md` first, then `reference/rules.md`, the phase file, the project gotchas it names (`start-run.mjs` prints them as `READ` lines in code, verify and review), `state.json`, the slice's plan and spec rows).

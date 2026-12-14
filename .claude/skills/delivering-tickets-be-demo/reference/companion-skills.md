# Companion skills

From `mattpocock/skills` (`https://github.com/mattpocock/skills`), always the author's latest, installed for every agent with `npx skills` (`install.mjs --companions`). Invoke each by the name the agent adapter gives, once per phase unless the phase loops.

| Skill | Phase | Use |
| --- | --- | --- |
| `grilling` | 1 spec, 1-bug, respec | open questions only, after the sources and default answers |
| `domain-modeling` | 1 spec | new terms → project glossary; long-lived decision → ADR proposal |
| `research` | 1 spec | facts the ticket sources cannot give (library, standard, external API) |
| `diagnosing-bugs` | 1-bug, 3 code (bug), test-real | red loop, root cause; fix phases in phase 3 |
| `codebase-design` | 2 plan | a new module, shared component or interface |
| `prototype` | 2 plan | throwaway UI when G1 picks it |
| `tdd` | 3 code | tests first at the G1-approved seams |
| `code-review` | 5 review | Standards and Spec axes |
| `pr` | 6 ship | PR body, only when config `git.flow` is `pr` |
| `retro` | retro | the improvement categories and where each fix belongs (check over rule, review over implementation). User-invoked only (`disable-model-invocation`): read its `SKILL.md` and apply it, never wait for the user to run it |
| `writing-for-agents` | retro | edits to skills, rules and agent instruction files |
| `setup-matt-pocock-skills` | onboarding | once per repo, when the repo has never run it |

The glossary those skills call `GLOSSARY.md` is the project's `glossaryPath`.

## Check

`start-run.mjs` checks that every skill in the table is installed for the agent running. A missing one prints `COMPANION MISSING <name>`.

## Missing skill

1. Update the collection for this agent (`node <skill>/scripts/install.mjs --companions`), then ask the user to restart the session if the agent loads skills only at start.
2. Still missing → the author renamed or removed it. Name it to the user, say which phase needs it, and stop that phase; propose the replacement when a new skill in the collection covers the same use. Never run the phase without it.

## New skills

After an update, `install.mjs --companions` lists skills in the collection that are neither in the table above nor under *Reviewed, not used* (`NEW IN COLLECTION …`). For each, propose the phase where it fits and why. Approved → add it to the table; rejected → add it to *Reviewed, not used* with the date, so it is not proposed again. Either way a skill change: CHANGELOG entry.

## Reviewed, not used

In the collection when this skill was designed (2026-12-14), not part of the flow: `ask-matt`, `chief-of-staff`, `claude-handoff`, `git-guardrails-claude-code`, `grill-me`, `grill-with-docs`, `handoff`, `implement`, `implement-spec`, `improve-codebase-architecture`, `loop-me`, `migrate-to-shoehorn`, `scaffold-exercises`, `setup-pre-commit`, `setup-ts-deep-modules`, `software-factory`, `teach`, `to-questionnaire`, `to-spec`, `to-tickets`, `triage`, `wait-what`, `wayfinder`, `wizard`, `writing-beats`, `writing-fragments`, `writing-shape`.

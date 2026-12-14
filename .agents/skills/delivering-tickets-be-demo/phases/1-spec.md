# Phase 1 — spec digest

Goal: one short doc that tells, per AC, what changes where (this project, another team or service), which APIs change, and what is still unclear. No translation of the ticket.

## Steps

Steps 1–2 run in **one sub-agent** when the agent has them (SKILL.md → *Sub-agents*): raw ticket and document payloads stay out of the main context. It writes `state.json` (`title`, `sources`) and the snapshots, and returns a per-AC fact digest (≤ 60 lines: AC id, short text bound to the source wording, owner, APIs, unclear points). The main session continues from step 3 with that digest.

0. **Branch and work tree** (new ticket, main session, before reading sources):
   1. Ask which branch is the integration branch (recommend the current one). A new branch → ask its base in the same question (recommend the config's `git.baseBranch`).
   2. `git status --porcelain` must be empty: the checks treat every uncommitted file as this ticket's. Files of other work → ask the user (commit / stash / keep); keep → their paths go to `state.acceptedPreexisting`.
   3. A branch other than the current one → switch to it now (`git switch <branch>`, or `git switch -c <branch> <base>`).
   4. `node <skill>/scripts/check-ship.mjs --key <KEY> --branch-only`: FAIL (the name breaks `git.branchPattern`) → the rename it prints is a G1 question.

   Once step 1 has created `state.json`, the main session writes `branch` and `acceptedPreexisting` (`set-state.mjs`).
1. **Ticket.** Read the ticket through its source type (`reference/source-check.md` → *Sources*): title, type, description, status, sub-tasks, linked documents. Create `.delivery/<key>/state.json` (`reference/state.md`) with `phase: "spec"`, `type` and `sources.ticket`. Save the ticket body as a snapshot (`.delivery/<key>/sources/ticket-<version>.md`). Type bug → `type: "bug"`: the sub-agent still runs step 2 for the story the bug links, adds the bug facts of `phases/1-bug.md` step 1 to its digest, and the main session continues in `phases/1-bug.md` instead of step 3 onward. Otherwise `type: "story"`.
2. **Linked documents.** For each document the ticket links (capability `doc-source:<kind>` on for its kind; otherwise ask the user for a file): read the latest version, note its version, save it as a snapshot under `.delivery/<key>/sources/`, and store it in `state.sources`. Capability `api-contract` on → snapshot the contract scoped to the ticket's endpoints. Capability `design-assets` on → mockups per `capabilities/design-assets/CAPABILITY.md`. Output = facts per AC, not a translation.
   - **AC quotes.** An AC sentence quoted by a second document (API doc, sub-task) is compared with the main source's wording; a mismatch is a section 5 row decided by the main source.
   - Facts the sources cannot give (a library's behaviour, a standard, an external API) → `research` companion skill, findings to `.delivery/<key>/sources/research.md`.
3. **Earlier delivery.** `git log --grep <KEY>` finds commits, or the ticket is reopened → the run is a delta on that code: set `state.sinceRef` to the parent of the first commit that brought this ticket's code, and list the delivered ACs in spec section 1.
4. **Code map.** One sub-agent (a read-only explorer when the agent has one): for each AC, which file today renders or calls the thing the AC changes (file paths only). Their content is read in phase 3, slice by slice.
5. **Classify each AC** by owner: `local` (this project's code changes), `display` (this project only shows data another service starts returning), `external` (another team or service does all of it; this project verifies). When another service owns a computation, this project never recomputes it.
6. **Mode.** Apply SKILL.md → *Mode* (an explicit `--lite` / `--full` wins). Store `state.mode`; G1 confirms it.
7. **Gaps.** Answer every doubt from the sources first (ticket, linked docs, API contract, mockup notes, existing code, the project glossary and ADRs), then from the **default answers** below. Only what neither settles becomes an open question. A default answer is a section 5 row with source `default: <rule>` and its evidence; G1 shows it in the summary table, where the user can overturn it.
   - **Newer source wins.** Behaviour and wording: the main spec's latest version over a quote in another document over the mockup. Data format: the API contract over the mockup. Look: the mockup.
   - **Shipped behaviour stands.** An AC sentence unchanged since an earlier delivery keeps the behaviour that delivery shipped and its section 5 answer; cite it.
   - **Sibling answers carry over.** A point already decided for another ticket of the same epic or component takes that answer: search `docs/tickets/*/*-spec.md` section 5.
   - **Owner's output is the owner's.** In a payload or file another service builds, a difference from the spec wording is a note for that team in report section 3, never a blocker: the test asserts what the AC states and nothing more.
   - **An AC's own lines follow the project rules.** Code that renders or triggers what an AC states is in scope even when it predates the ticket; rule breaks on other lines stay report-only.
   - **Narrowest style fix.** A style AC changes only the component on the reported path and only the elements and states the AC or design names.

   A question only the product owner, design or another team can settle gets a G1 recommendation the build follows, and a row in `docs/tickets/<KEY>/<KEY>-gap.md` (`templates/gap.md`). Their answers go to its *Answers* table and to the section 5 row they change.

   Run the `grilling` companion skill limited to the open questions; each question states **AC**, **what is unclear**, **options**, **recommended answer bound to the AC text**. Unanswered questions go to G1.
8. **Record decisions in one place.** Every question, settled by the sources or answered by the user, gets one row in spec section 5 with answer and source, written with `spec-decision.mjs` (`--q Qn --decision … --source …`, or `--add "<row>"`); the reasoning behind an answer goes to `state.notes`.
9. **Domain terms and long-lived decisions** with the `domain-modeling` companion skill (its ADR criteria apply): new business terms → the project glossary (`glossaryPath`); a decision that outlives this ticket → an ADR proposal for G1, written only once approved. Propose one only when no existing source states it; a business rule a test can check gets a test instead. Skip when nothing is new.
10. **Write `docs/tickets/<KEY>/<KEY>-spec.md`** from `templates/spec.md`. Run `node <skill>/scripts/check-source-fingerprint.mjs --key <KEY> --update` after every snapshot is saved, then `transition-state.mjs --key <KEY> --to plan --next "phase 2: plan AC tests and slices" --reason "spec digest complete"` and go straight on to phase 2 (no clear point: the plan reuses the code map in context).

## Done when

- Every AC appears once in the AC table, with its owner.
- Every API the project calls or that changes is listed with request / response deltas.
- Every open question names its AC; every settled one has its answer and source in section 5.
- `state.mode` and `state.branch` are set; `check-ship.mjs --branch-only` is OK or its rename is a G1 question.
- Every source is snapshotted and fingerprinted.
- `check-ac-trace.mjs --key <KEY>` prints the spec within its size limit (AC lines may still fail before phase 2).

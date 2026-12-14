# Retro (every `retro.every` done tickets)

Run when phase 7 finds the retro queue at or over config `retro.every` (default 7) and the user agrees. It is a gate: propose, the user picks, then write.

## Steps

1. **Read** `.delivery/retro-queue.md` (config `paths.retroQueue`) and, for a note that needs detail, that ticket's report and `.delivery/<key>/logs/`.
2. **Group** the notes into repeated problems (same cause on two or more tickets first, then single costly ones). Read the `retro` companion's `SKILL.md` (it is user-invoked only, so read it rather than invoke it) and apply its categories and its *Implementation vs Review* rule to the queue, not to one session: a mechanical violation gets a check, a judgement call gets a standards line, and instruction files carry pointers only. For each problem, give the first category that fits:
   - **Automated check:** a machine could catch it → a regression test, a project script, a lint rule or a guard. An existing check that sat unwired or broken is the finding.
   - **Coding standard:** review caught it late or missed it → a line in the project's standards file (config `docs.standards`).
   - **Navigation:** finding a file or fact took long → a pointer where it was needed.
   - **Tool economy:** an expensive call → a filter in the command or a script.
   - **Steering:** a line in the skill or an instruction file that did not change what the agent did → delete or sharpen it.
   - **Information access:** a fact the agent could not reach → an access path (script, MCP, standing request).
   - **Gotcha:** only when nothing above can encode it, and only if it is new, verified (root cause shown), recurring, and has a concrete fix: `- **<symptom>** — cause: <…>. Fix: <…>. (<KEY>)`, max 2 lines, in `docs/delivery/gotchas/<topic>.md`, each file ≤ 4 KB.
3. **Home** of each change (ADR 0006): true for this project only → the project; true for every project using the flow → the skill; unsure → the project.
4. **Propose** every candidate in one message, ordered by cost to the tickets, with its home and reason, then ask (multi-select; group by file when there are many). Rejected items of earlier retros (their *Rejected* sections) are not proposed again unless new evidence appears.
5. **Write** only the picked items, with the `writing-for-agents` companion skill for skill and instruction edits. A picked change to project code or config passes `slice-gate.mjs --label retro`. A skill change: edit the skill, add a CHANGELOG entry, bump the patch version, and commit it in the skill's own repository.
6. **Report** `docs/delivery/retro/<yyyy-mm-dd>-retro-<n>.md` (config `paths.retro`; the project's existing retro folder when onboarding found one) from `templates/retro.md`, and one line in that folder's `INDEX.md`.
7. **Clear** the queue (keep the file, empty it), commit the report, the queue and the project changes as `retro <n>` on the current branch per the project's commit format, and push per the user's answer.

## Done when

- Every repeated problem has a category, a home and a verdict (picked / rejected with reason).
- Picked project changes are green; picked skill changes are committed with a CHANGELOG entry.
- The retro report and its index line exist; the queue is empty.

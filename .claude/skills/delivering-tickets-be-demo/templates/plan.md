<!-- Write the content in the config's `language`; keep these headings, section numbers and table columns as they are (scripts read them). -->
# <KEY>: Plan

Spec: [<KEY>-spec.md](<KEY>-spec.md) (decisions and questions: spec section 5). Mode: full.

## 0. Slices

| Slice | AC | Main files | Unit / component tests | E2E | Depends on |
| --- | --- | --- | --- | --- | --- |
| S1 | AC01, AC02 | | `<file>.test.<ext>` | TC-XX-001..003 | — |
| S2 | AC04 | | | | S1 |

## 1. Changes per AC

| AC | Files (new / changed) | Change | Strings / locale keys | Loading / error / empty |
| --- | --- | --- | --- | --- |

Shared files (G1 approves each):

| File | Why the feature is not enough | Default kept | Consumers |
| --- | --- | --- | --- |

## 2. Tests per AC

Test design: `.delivery/<key>/test-design.json`.

| AC | Unit / component (file: case) | E2E (TC: case) | Visual | Real API |
| --- | --- | --- | --- | --- |
| AC01 | `<file>.test.<ext>`: <case> | TC-XX-001: <case> | — | — |

## 3. Test data (capability `real-api`)

| AC | Branch to test | Data state needed | How (exists / seed / external) | Notes (consumed by, order) |
| --- | --- | --- | --- | --- |

## 4. Shared-environment writes (approved at G1)

| # | Action | Account | Target | Irreversible? |
| --- | --- | --- | --- | --- |

## 5. External requests

<Each request per `templates/external-request.md`.>

## 6. Test → evidence map

`.delivery/<key>/evidence-map.json`: <test → AC; happy cases cover every AC>.

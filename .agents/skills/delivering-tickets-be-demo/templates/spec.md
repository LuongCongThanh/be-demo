<!-- Write the content in the config's `language`; keep these headings, section numbers and table columns as they are (scripts read them). -->
# <KEY>: <ticket title> — Spec

|  |  |
| --- | --- |
| Ticket | [<KEY>](<url>) |
| Linked docs | <title> (<version>) / — |
| API contract | <link or file> / — |
| External status | <ready / in progress / not started / —> |

## 1. What the ticket does

<2–4 sentences: the business change, who uses it, what another service does, what this project does.>

<Bug only:>

| Bug |  |
| --- | --- |
| Environment / role | |
| Steps to reproduce | |
| Actual → expected | |
| Red command | `<command>` → <symptom> |
| Root cause | `<file:line>`: <mechanism>; confirmed by <probe> |
| Regression seam | <seam> / no proper seam: <G1 proposal> |

Trace to origin (`phases/1-bug.md` step 3):

| Bug line | Origin AC / decision (ticket, version) | Code today | Verdict |
| --- | --- | --- | --- |
| AC01 | | <behaviour, file:line> | bug / fixed, not deployed (`<sha>`) / fixed on base (`<sha>`) / not a bug? / spec moved / gap |

## 2. AC table

| AC | Short text (bound to the source wording) | Owner | Other service does | This project does | Screen / area | Mockup |
| --- | --- | --- | --- | --- | --- | --- |
| AC01 | | local / display / external / not a bug (PO) | | | | `mockup-notes.md#ac01` / — |

To code: <ACs>. External: <ACs> (still verified).

## 3. API

| API | New / changed | Request / response change | AC |
| --- | --- | --- | --- |

New errors to handle: <status — message — what this project does>.

## 4. Screens / modules

<Per screen or module: main states, show / hide conditions.>

## 5. Questions and decisions

The only home of ticket decisions; plan and report never copy them. Each cell ≤ 120 characters; reasoning in `state.notes`.

| # | AC | What is unclear | Options | Recommendation (bound to the AC) | Decision | Source (doc / user, date / default: rule) | Long-lived? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | | | | | <empty = open, asked at G1> | | no / [ADR-000N](<path>) |

New glossary terms: <list / none>.

## 6. Plan (lite mode only)

Mode: lite. One slice `S1`.

| AC | Files (new / changed) | Change | Unit / component tests | E2E | Visual | Real API |
| --- | --- | --- | --- | --- | --- | --- |

Strings / locale keys: <…>. Loading / error / empty: <…>. Shared-environment writes: <none / list>.

## 7. Source change history

Only when a source changed after phase 1 (respec). Section 2 is always the latest.

| Date | Source (old → new version) | AC | Kind (added / changed / removed / wording) | Change (quote) | Impact (slice, file, test) | Found in phase |
| --- | --- | --- | --- | --- | --- | --- |

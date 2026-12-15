```
<subject in config git.commitFormat, default "<KEY>: <ticket title as an imperative">

- <what was built, one bullet per user-visible change, AC ids in brackets>
- <ACs left unchanged and why: not a bug (PO), built by another service, fixed by an earlier commit `<sha>`>
- <bug only: root cause, the hypothesis that proved true and the probe that confirmed it>
- <ACs still open: AC id, the test that stays red, what it waits for>
- <tests added: unit / component / e2e / visual / real-API>
- <docs: spec, plan, report, state, evidence>
```

Wrap body lines at 100 characters (commitlint `body-max-line-length`).

Language: config `git.commitLanguage` (default English). No AI attribution. Write it to `.delivery/<key>/commit-msg.txt`.

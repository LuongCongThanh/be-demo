# Capability `evidence-media`

Screenshots, step images, video and traces of the ticket's E2E tests are kept in `evidence/<KEY>/` for people who review the ticket. The agent never needs them: `evidence/<KEY>/INDEX.md` and the logs are its proof.

## When it applies

On when capability `e2e` is on and the user wants visual evidence in the repo; the config switch is `evidence.media`. Off (default) → text-only evidence: `INDEX.md` (AC, test, kind, result, first error) and the verify logs.

## Config

```json
"evidence": { "media": true, "maxFileMB": 5 },
"capabilities": { "evidence-media": { "enabled": true } }
```

`evidence.media` is what `collect-evidence.mjs` reads; the capability entry records the user's choice at onboarding.

## Steps it adds

- **Verify, record:** the recording run turns media on for that run only, e.g. Playwright `--config` with `use: { screenshot: 'on', video: 'on', trace: 'retain-on-failure' }` or the matching CLI options. Slice runs stay without media.
- **Verify, collect:** `collect-evidence.mjs` copies each mapped test's `final` screenshot, `step-*` images, video and trace, named `<KEY>_<AC>_<test>-<title>_<what>.<ext>`. Each test keeps only its latest run.
- **Ship:** a file over `evidence.maxFileMB` is listed as `LARGE`; ask the user before committing it (`state.approvedLargeFiles` then lets `check-staged.mjs` pass it). Prefer a shorter video over a larger limit.
- Evidence images never show secrets: mask tokens, personal data of real people and environment URLs that carry credentials before recording.

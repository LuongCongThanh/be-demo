# Capability `i18n`

Every user-facing string goes through the project's translation layer, and every key the ticket adds exists in every locale.

## When it applies

On when onboarding finds a translation library (next-intl, i18next, react-i18next, vue-i18n, react-intl, Angular i18n, gettext) or locale files (`locales/`, `lang/`, `i18n/`, `*.po`), and the user approves.

## Config

```json
"localePaths": ["src/lang/en.json", "src/lang/fr.json"],
"capabilities": {
  "i18n": {
    "enabled": true,
    "check": "node {skill}/capabilities/i18n/scripts/check-i18n-keys.mjs",
    "files": ["src/lang/en.json", "src/lang/fr.json"]
  }
}
```

- `files` (optional): the locale files to compare; default `localePaths`.
- `check`: run by `slice-gate.mjs` on every slice and at verify. The project has its own key checker (i18next-parser, `lingui extract --clean`, a lint rule) → put that command here instead.

## Steps it adds

- **Plan:** each AC with new UI text lists its new keys (name and the text per locale, or "text from PO" when the translation is not given yet). A missing translation is a spec question, not a guess.
- **Code:** no hard-coded user-facing text; reuse an existing key before adding one; follow the project's key naming.
- **Verify / review:** the check is green: every key added since the base branch exists in every locale file and is non-empty. Text still missing from the PO → spec question with the AC; never ship an empty value or a copy of another language without the user's approval.

## Script

`scripts/check-i18n-keys.mjs [--since <ref>]`: JSON locale files, nested or flat. Base: merge-base with `git.baseBranch` (or `--since`). Prints `FAIL i18n: <key>: missing in <file>` / `empty in <file>`, then `I18N OK` or `I18N RED`.

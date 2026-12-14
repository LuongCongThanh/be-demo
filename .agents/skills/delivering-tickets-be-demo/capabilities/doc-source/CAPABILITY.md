# Capability `doc-source:<kind>`

Tickets link documents that hold the real requirements (a spec page, a design note, a field-mapping table). This capability reads them through the agent's tools, saves the version the ticket is built on, and finds later edits.

## When it applies

One entry per kind the project's tickets link and the agent can read:

| Kind | Read with |
| --- | --- |
| `confluence` | Atlassian MCP (`getConfluencePage` / `getConfluenceContent`), body as Markdown, `version.number` |
| `notion` | Notion MCP, page `last_edited_time` as the version |
| `google-docs` | Google Drive / Docs MCP, `modifiedTime` / revision id |
| `url` | a public page fetch; the version is the page's own date, else the snapshot hash |
| `file` | a file the user gives (`.docx` converted by the project's tool, `.md`, `.pdf` text) |

No tool for a kind → off for that kind: ask the user to export the document as a file (`file`). An MCP that is configured but fails to connect → ask the user to reconnect it; never read around it.

## Config

```json
"capabilities": {
  "doc-source:confluence": { "enabled": true, "tool": "atlassian MCP", "site": "example.atlassian.net" },
  "doc-source:file": { "enabled": true }
}
```

## Steps it adds

- **Spec (phase 1, linked documents):** for each linked document, read its latest version, write the text you read to a temporary file, then:

  ```bash
  node <skill>/capabilities/doc-source/scripts/save-snapshot.mjs --key <KEY> --name <spec|design|…> --kind <kind> --from <tmp file> --version <version> --url <link>
  node <skill>/scripts/check-source-fingerprint.mjs --key <KEY> --update
  ```

  The spec quotes the document per AC (facts, not a translation). Images in the document that are mockups → capability `design-assets`.
- **Source check** (G1, G2, resume): read the document again; same version → nothing. A new version → `save-snapshot.mjs … --check` shows the changed lines; a change to what the ticket builds → respec (delta loop), then save without `--check`. A change outside the ticket → the user agrees, then save.
- Snapshots are committed with the state (`.delivery/<key>/sources/`), so they never hold credentials; a document that contains secrets is quoted, not saved.

## Script

`scripts/save-snapshot.mjs --key <KEY> --name <name> --from <file> [--kind k] [--version v] [--url u] [--check]`: writes `.delivery/<key>/sources/<name>.md` and `state.sources.<name>` (`kind`, `url`, `version`, `snapshot`, `sha256`, `fetchedAt`). Prints `SNAPSHOT NEW|SAME|CHANGED` (changed lines with `-` / `+`); `--check` writes nothing and exits 1 on a change.

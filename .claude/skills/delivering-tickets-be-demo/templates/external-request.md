<!-- Written in the language the receiving team reads. -->
**[<KEY> / <ACxx>] <one sentence: the problem>**

- **AC:** <ACxx — the AC sentence, quoted briefly>
- **What fails or is missing:** <the concrete symptom>
  - Request: `<METHOD> <path>` body `<…>` (account `<user>`)
  - Response: `<status>` `<message>`, correlation id `<id / none>`, at `<ISO time UTC>`
  - Tried: <variants called to narrow it down>
- **Impact:** <which ACs / tests cannot run on real data; whether this project is affected>
- **Needed:** <the concrete action: check logs / fix the API / create data with conditions X, Y, Z>
- **We will then:** <the command or test to re-run>

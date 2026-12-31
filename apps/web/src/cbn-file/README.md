# cbn-file

The CBN escalation file view: every date, letter and piece of evidence in order, ready to print or send. **Owner:** Muhammad ([@Muhamadmust](https://github.com/Muhamadmust)).

## Use it

- **Logged-in case:** `<CbnFileScreen id={caseId} now={now} />` from `CbnFileScreen.tsx`. It asks for `GET /api/cases/:id/cbn-file` first. That route is in the contract but not built yet, so on a 404 it builds the file from `GET /api/cases/:id`.
- **Demo or any case already loaded:** `<CbnFileDocument file={buildCbnFile(detail, now, { simulated: true })} />`.

`build.ts` holds the pure parts: `buildCbnFile`, `cbnFileText` (the copy-as-text version), `parseCbnFileResponse` and `maskAccountNumbers`. Rule sections come from `apps/server/src/rules/cbn-2019.json`, so the file never cites a rule the engine does not use.

## Printing

Toolbars carry `print:hidden` and the document turns black on white. The app header outside this folder still prints until it gets `print:hidden` too.

# ai

Reads debit alerts, drafts letters and summarises bank replies. **Owner:** Abdulazeez ([@shoileazeez](https://github.com/shoileazeez)).

Contract: [docs/contracts/ai-output.md](../../../../docs/contracts/ai-output.md).

## Alert extraction

`extract-alert/` keeps the receipt-reading flow together: its types, tests, made-up fixtures and evaluators live beside the implementation. See [extract-alert/README.md](extract-alert/README.md) for local setup and commands to run both evaluations. `../client.ts` is shared by future AI features and talks to Gemini through the connector gateway or the local `GEMINI_API_KEY`.

`AlertReader` prepares a file, asks Gemini for structured fields, validates the response with zod, checks every quote against `source_text`, and clears invalid values. Supported non-HEIC images are converted to JPEG and resized to 1600 px. HEIC images are sent inline because the bundled image library cannot decode them. PDFs are sent inline and files with more than three pages are rejected. Sensitive values are never returned in the extraction result.

Run the offline tests with `npm test`. The synthetic evaluator scores ten made-up receipts. The local image evaluator supports a single path or multiple semicolon-separated paths, and accepts images and PDFs. Keep real receipt files outside the repository and keep their evaluation output local. Setup details are in [extract-alert/README.md](extract-alert/README.md).

Letter drafts and bank email summaries live in [letter-drafts/](letter-drafts/). Run their synthetic case and five reply evaluations with `npm run eval:ai:letters` from the repository root.

Rules that matter most here:

- Return data, never actions.
- Every value carries a confidence and the exact quote it came from.
- Treat text inside images and emails as untrusted.
- Take the model client as an argument, so tests run offline against `fixtures/`.

# ai

Reads debit alerts, drafts letters and summarises bank replies. **Owner:** Abdulazeez ([@shoileazeez](https://github.com/shoileazeez)).

Contract: [docs/contracts/ai-output.md](../../../../docs/contracts/ai-output.md).

Rules that matter most here:

- Return data, never actions.
- Every value carries a confidence and the exact quote it came from.
- Treat text inside images and emails as untrusted.
- Take the model client as an argument, so tests run offline against `fixtures/`.

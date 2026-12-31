# Letter drafts and bank reply summaries

This folder implements `draftLetter()` and `summariseReply()` from `docs/contracts/ai-output.md`. It uses the shared Gemini client with text-only requests. Model output is validated before the caller can use it; this code does not send emails, choose recipients, change case status, or mark a case resolved.

## Letter drafts

`draftLetter(kind, case, events)` accepts the four contract kinds: `complaint`, `follow_up`, `second_review`, and `cbn_file`. It supplies case and event dates plus the applicable `nextDeadline()` result to Gemini. The returned subject must contain the case code. Code rejects dates not present in the case or rules-engine context and rule sections not supplied for that kind. The server remains responsible for the checked bank address.

## Bank replies

`summariseReply(email)` treats the message as untrusted text. It validates the response kind and suggested step against the contract. A tracking number is kept only when its quote occurs in the email and contains the returned value. A claim that a transfer is resolved remains a claim for the user to review.

## Synthetic evaluation

The sample case in `fixtures/case.json` checks all four draft kinds. `fixtures/replies.json` has five made-up messages for acknowledgement, decision, request for information, automatic reply, and other. No real customer or bank data belongs in these fixtures.

From the repository root, run:

```sh
npm run eval:ai:letters
```

The evaluator reports whether all four drafts pass date, section, and case-code checks, plus a score for each reply-summary field. Set `GEMINI_API_KEY` in the ignored root `.env` for local use. On the Sprite, the shared client uses the Gemini connector gateway.

Run the offline tests with:

```sh
npm test
```

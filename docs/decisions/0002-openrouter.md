# 0002. AI model access through OpenRouter

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Hussein Yahaya (lead)
- **Supersedes:** the AI model line of [0001](0001-stack.md)

## Context

0001 chose the Anthropic connector. That ties us to one provider and needs a separate Anthropic account with billing. The Sprites connector catalogue also offers OpenRouter, which reaches many model providers through one OpenAI-compatible API, and Fly can provide it as a managed connector without a separate OpenRouter sign-up.

## Decision

- All model calls go through the **OpenRouter connector**.
- The model is a config value, `AI_MODEL`, picked at kickoff. It must read images (debit alerts are screenshots) and return strict JSON.
- Code calls the OpenAI-compatible chat completions API, so it does not depend on one provider's SDK.

## Consequences

- We can try two or three models against the receipt fixtures (`npm run eval:ai`) and keep the best one, with no code change.
- **To check on Dec 26 (Hussein):** that the connector forwards image input, and how managed access is billed (Fly's pages say both "included in your Sprites plan" and "buy prepaid credits"). If image input is not forwarded, connect our own OpenRouter key instead of managed access.
- If OpenRouter fails us, the injectable client means only `apps/server/src/ai/` and `connectors.ts` change.

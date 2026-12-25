# 0002. AI model: Google Gemini on the free tier

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Hussein Yahaya (lead)
- **Supersedes:** the AI model line of [0001](0001-stack.md)

## Context

0001 chose the Anthropic connector, which needs a paid account. We want the AI part to cost nothing during the hackathon. The spec already allows a Gemini connector, and the Sprites connector catalogue lists Google Gemini.

## Decision

- All model calls go through the **Google Gemini connector**, using a **free-tier API key** from Google AI Studio.
- Replies use Gemini's structured output (a response schema), so we get JSON that `zod` then checks.
- The model is a config value, `AI_MODEL`, picked at kickoff. It must read images, because debit alerts are screenshots.
- Each developer uses their own free key locally, so we do not share one key's rate limit.

## Consequences

- No AI bill during the hackathon.
- **Rate limits.** The free tier caps requests per minute and per day. Run `npm run eval:ai` on purpose, not in a loop, and cache results in tests.
- **Data use.** On the free tier Google may use prompts to improve its products. That is fine for our made-up cases. A real operator's case is masked first, or run on a paid key.
- **To check on Dec 26 (Hussein):** that the Gemini connector forwards image input and structured output.
- If Gemini fails us, the injectable client means only `apps/server/src/ai/` and `connectors.ts` change. OpenRouter is the fallback, since it also offers free models.

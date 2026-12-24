# 0001. Stack: one TypeScript codebase on one Sprite

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** Hussein Yahaya (lead)

## Context

Six people with different backgrounds (Rust, Go, PHP and Laravel, React, MERN, Python) must build one product in six days and review each other's work. The spec allows any web framework and any of the OpenAI, Anthropic or Gemini connectors. Hack-mas requires the agent to run on a Fly.io Sprite and use at least one connector.

## Decision

- **One language: TypeScript**, strict mode, for both server and web app, in one repository with npm workspaces (`apps/server`, `apps/web`). Anyone can read and review anyone's pull request.
- **Server:** Node 22 and Express. Most of the team already knows it.
- **Database:** SQLite file on the Sprite's disk. No database server to run, and the Sprite keeps its disk while asleep.
- **Web app:** React, Vite and Tailwind, matching the frontend members' skills. Built to static files and served by the Express server, so one process runs on the Sprite.
- **Validation:** `zod` at every boundary.
- **Tests:** Vitest for both apps.
- **AI model:** Anthropic (Claude) through the Sprites connector. Strong at reading images and following strict output shapes, and the connector keeps the key off the Sprite.
- **Inbox and evidence:** AgentMail and Box connectors, as the spec says. Box also enters the Box partner prize.

## Consequences

- One `npm install`, one CI job, one deploy.
- Members coming from PHP, Go or Rust learn some TypeScript, but stay in one folder with clear contracts.
- SQLite limits us to one Sprite. That is fine for a hackathon and for a single operator's cases.
- If the Anthropic connector misbehaves, the AI functions take an injectable client, so switching to the OpenAI connector touches only `apps/server/src/ai/` and `connectors.ts`.

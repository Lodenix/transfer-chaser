# infra/sprite

How Chaser runs on its Fly.io Sprite. **Owner:** Hussein ([@Al-hussein31](https://github.com/Al-hussein31)).

The Fly.io Free plan allows one user, so only Hussein deploys. Everyone else builds and tests locally and reaches the Sprite through `main`.

## Plan for Dec 26

1. Create the Sprite `chaser` in the `hussein-yahaya` organization.
2. Add connectors in the Fly dashboard (Sprites, then Connectors): Google Gemini, AgentMail, Box. Grant them to the `chaser` Sprite only.
3. Clone the repository on the Sprite, `npm ci`, `npm run build`, start the server on the Sprite's HTTP port.
4. Point the AgentMail webhook at `https://<sprite-url>/webhooks/agentmail` and set its secret.
5. Add a Sprites Automation that runs `npm run tick --workspace apps/server` daily at 07:00 Lagos time.
6. Wake-up test: let the Sprite sleep, send an email to the case inbox, and check that a `bank_reply_received` event appears.

Deploy steps and commands go here once they are proven.

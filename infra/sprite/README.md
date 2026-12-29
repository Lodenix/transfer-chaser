# infra/sprite

How Chaser runs on its Fly.io Sprite. **Owner:** Hussein ([@Al-hussein31](https://github.com/Al-hussein31)).

The Fly.io Free plan allows one user, so only Hussein deploys. Everyone else builds and tests locally and reaches the Sprite through `main`.

Commands come from the Sprites 2 docs ([docs.fly.io/sprites](https://docs.fly.io/sprites)). Lines marked **check** have not been run on our Sprite yet; fix them here once they are proven.

## How keys reach the code

On the Sprite, Gemini, AgentMail and Box are called through the connector gateway. The gateway adds the key, so no provider key is ever on the Sprite. [`apps/server/src/connectors.ts`](../../apps/server/src/connectors.ts) picks the address:

| Variable | On the Sprite | Locally |
|---|---|---|
| `GEMINI_GATEWAY_URL`, `AGENTMAIL_GATEWAY_URL`, `BOX_GATEWAY_URL` | The `gateway_base_url` of each connector (step 3) | Leave empty |
| `GEMINI_API_KEY`, `AGENTMAIL_API_KEY`, `BOX_DEVELOPER_TOKEN` | Leave empty | Your own key |

When a gateway address is set, it wins and no key is sent.

## Deploy steps

1. **Create the Sprite** in the `hussein-yahaya` organization. **check**

   ```bash
   fly sprites create -o hussein-yahaya chaser
   ```

2. **Grant the connectors.** In the Fly dashboard (Sprites, then Connectors), Google Gemini, AgentMail and Box are already set up with the `chaser*` name prefix, so the `chaser` Sprite can use them.

3. **Find the gateway addresses.** On the Sprite:

   ```bash
   for p in gemini agentmail box; do sprite-env connectors find "$p"; done
   ```

   Each prints JSON. Copy `connector.gateway_base_url` into `.env` as `GEMINI_GATEWAY_URL`, `AGENTMAIL_GATEWAY_URL` and `BOX_GATEWAY_URL`, and read `connector.usage_snippet` to confirm which path follows the address (for AgentMail, `/v0/inboxes/...`). **check** the provider names: `sprite-env connectors list` shows them.

4. **Install and start the server** on port 8080, as a service so it starts again whenever the Sprite wakes:

   ```bash
   git clone https://github.com/Lodenix/transfer-chaser.git && cd transfer-chaser
   npm ci && npm run build
   cp .env.example .env   # then fill in the Sprite values, PORT=8080
   sprite-env service register http --port 8080 --protocol http --restart always \
     -- node --env-file=.env apps/server/dist/index.js
   ```

5. **Make the URL public**, so AgentMail can reach the webhook. The signature check protects it. **check**

   ```bash
   fly sprites config update -o hussein-yahaya chaser --url-auth public
   ```

6. **Create the AgentMail webhook** for the case inbox, from the Sprite, through the gateway:

   ```bash
   curl -sS -X POST "$AGENTMAIL_GATEWAY_URL/v0/inboxes/lodenix-chaser%40agentmail.to/webhooks" \
     -H 'content-type: application/json' \
     -d '{"url":"https://<sprite-url>/webhooks/agentmail","event_types":["message.received"]}'
   ```

   The answer has a `secret` starting with `whsec_`. Put it in `.env` as `AGENTMAIL_WEBHOOK_SECRET`; it is the one secret the Sprite holds, because the server needs it to check signatures. Never paste it anywhere else.

7. **Add the daily check**: a Sprites Automation at 07:00 Lagos time. **check**

   ```bash
   fly sprites automations create -o hussein-yahaya chaser daily-tick \
     --cron '0 7 * * *' --timezone Africa/Lagos \
     --exec -- /bin/sh -c 'cd ~/transfer-chaser && npm run tick --workspace apps/server'
   ```

   A missed run is caught up once, within an hour. To change the time zone, delete the automation and create it again.

8. **Wake-up test.** Let the Sprite sleep (it idles after 30 seconds), send an email to `lodenix-chaser@agentmail.to` with a case code such as `CH-0001` in the subject, and check the server log for `filed ... under case`.

## Updating

```bash
cd ~/transfer-chaser && git pull && npm ci && npm run build && sprite-env service restart http
```

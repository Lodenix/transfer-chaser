# infra/sprite

How Chaser runs on its Fly.io Sprite. **Owner:** Hussein ([@Al-hussein31](https://github.com/Al-hussein31)).

The Fly.io Free plan allows one user, so only Hussein deploys. Everyone else builds and tests locally and reaches the Sprite through `main`.

Commands come from the Sprites 2 docs ([docs.fly.io/sprites](https://docs.fly.io/sprites)). Steps 1 to 4 were run on Dec 29; lines still marked **check** have not been run yet.

The organization's slug is `personal` (its name is Hussein Yahaya). Sprite URL: `https://chaser-bqsqq.sprites.app`; the server's service URL is `https://http--chaser--default--hussein-yahaya.sprites.app`.

## How keys reach the code

On the Sprite, Gemini, AgentMail and Box are called through the connector gateway. The gateway adds the key, so no provider key is ever on the Sprite. [`apps/server/src/connectors.ts`](../../apps/server/src/connectors.ts) picks the address:

| Variable | On the Sprite | Locally |
|---|---|---|
| `GEMINI_GATEWAY_URL`, `AGENTMAIL_GATEWAY_URL`, `BOX_GATEWAY_URL` | The `gateway_base_url` of each connector (step 3) | Leave empty |
| `GEMINI_API_KEY`, `AGENTMAIL_API_KEY`, `BOX_DEVELOPER_TOKEN` | Leave empty | Your own key |

When a gateway address is set, it wins and no key is sent.

## Deploy steps

1. **Create the Sprite.** Done Dec 29.

   ```bash
   fly sprites create -o personal chaser --skip-console
   fly sprites use chaser -o personal   # later commands in this folder target it
   ```

2. **Grant the connectors.** In the Fly dashboard (Sprites, then Connectors), Google Gemini, AgentMail and Box are already set up with the `chaser*` name prefix, so the `chaser` Sprite can use them.

3. **Find the gateway addresses.** From the Mac:

   ```bash
   for p in gemini agentmail box; do fly sprites connectors find "$p" -s chaser --json; done
   ```

   Copy each `connector.gateway_base_url` into the Sprite's `.env` as `GEMINI_GATEWAY_URL`, `AGENTMAIL_GATEWAY_URL` and `BOX_GATEWAY_URL`. All three are `connected`. Paths follow the address as in each provider's own API: `/v1beta/models/<model>:generateContent`, `/v0/inboxes/...`, `/2.0/folders/...`. Box uploads go to `/upload/files/content` on the same gateway address, at most 50 MiB.

   Checked Dec 29: AgentMail `/v0/auth/me` and the case inbox answer 200. Gemini `gemini-3.5-flash-lite` reads an inline image with a response schema (`gemini-2.5-flash` is closed to new users). Calls in quick succession on the free tier can get 403, so retry with a pause. Box answers `500 oauth_unreachable`: reconnect Box in the Fly dashboard.

4. **Install and start the server** on port 8080, as a service so it starts again whenever the Sprite wakes. Done Dec 29, from `dev` until the first release reaches `main`:

   ```bash
   git clone -b dev https://github.com/Lodenix/transfer-chaser.git && cd transfer-chaser
   npm ci && npm run build
   # .env: PORT=8080, DATABASE_PATH=/home/sprite/data/chaser.sqlite, AGENTMAIL_INBOX_ID,
   # AI_MODEL=gemini-3.5-flash-lite and the three *_GATEWAY_URL lines. chmod 600 .env
   sprite-env services create http --port 8080 --protocol http --restart always -- \
     /bin/sh -lc "cd /home/sprite/transfer-chaser && exec node --env-file=.env apps/server/dist/index.js"
   curl localhost:8080/api/health   # {"status":"ok"}
   ```

   The Sprite has Node 26 and git. `sprite-env services list` shows the service, its URL and its exposure, which stays `authenticated` until step 5.

5. **Make the URL public**, so AgentMail can reach the webhook. The signature check protects it. Done Dec 30.

   ```bash
   fly sprites config update -o personal chaser --url-auth public
   ```

6. **Create the AgentMail webhook** for the case inbox, from the Sprite, through the gateway. Done Dec 30 (webhook `ep_3OCP0oybtcoC3R9IBeMEdDXzVcX`).

   ```bash
   curl -sS -X POST "$AGENTMAIL_GATEWAY_URL/v0/inboxes/lodenix-chaser%40agentmail.to/webhooks" \
     -H 'content-type: application/json' \
     -d '{"url":"https://chaser-bqsqq.sprites.app/webhook/agentmail","event_types":["message.received"]}'
   ```

   The gateway only accepts this Sprite's own URL with the path `/webhook/agentmail` (singular), only `message.received`, and one inbox. Anything else gets `403`. It also refuses to list webhooks (`GET .../webhooks` is not supported by the connector), so keep the webhook ID above.

   The answer has a `secret` starting with `whsec_`. Put it in `.env` as `AGENTMAIL_WEBHOOK_SECRET` without printing it; it is the one secret the Sprite holds, because the server needs it to check signatures. Never paste it anywhere else. The server turns the webhook on only when this secret is set.

7. **Add the daily check**: a Sprites Automation at 07:00 Lagos time, once `npm run tick` is on the Sprite. Done Dec 30 (`--after sleep_if_woken`); the first run was Dec 31 at 07:00 Lagos time.

   ```bash
   fly sprites automations create -o personal chaser daily-tick \
     --cron '0 7 * * *' --timezone Africa/Lagos \
     --exec -- /bin/sh -c 'cd ~/transfer-chaser && npm run tick --workspace apps/server'
   ```

   A missed run is caught up once, within an hour. To change the time zone, delete the automation and create it again.

8. **Wake-up test.** Let the Sprite sleep (it idles after 30 seconds), send an email to `lodenix-chaser@agentmail.to` with a case code such as `CH-0001` in the subject, and check `inbox_messages` in the database. Done Dec 30: sent at 17:17:54 UTC while the Sprite was suspended, saved at 17:18:09 (unmatched, since no case CH-0001 existed yet).

## Updating

```bash
cd ~/transfer-chaser && git pull && npm ci && npm run build && sprite-env services restart http
```

`npm run build` builds both apps. The server serves the web app from `apps/web/dist` at the Sprite URL, next to `/api`. If that folder is missing, it logs a line and serves only the API.

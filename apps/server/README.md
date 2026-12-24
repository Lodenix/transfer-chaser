# apps/server

The API server: Node 22, Express, TypeScript, SQLite. Serves the built web app too, so one process runs on the Sprite.

**Owner:** Ibrahim ([@ibrahimyusuf2616-ai](https://github.com/ibrahimyusuf2616-ai)), except the folders below.

| Folder | Owner | Contract |
|---|---|---|
| `src/` (routes, db, uploads, login, banks) | Ibrahim | [api.md](../../docs/contracts/api.md), [data-model.md](../../docs/contracts/data-model.md) |
| `src/ai/` | Abdulazeez | [ai-output.md](../../docs/contracts/ai-output.md) |
| `src/rules/` | Jibril | [rules.md](../../docs/contracts/rules.md) |
| `src/inbox/`, `src/connectors.ts` | Hussein | [inbox.md](../../docs/contracts/inbox.md) |
| `src/contracts/` | Ibrahim, changed by `contract-change` PR | Types that mirror `docs/contracts/` |

Code starts on Dec 26.

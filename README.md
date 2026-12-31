# Yukino Ecomm

Yukino helps shoppers find products, track orders, confirm after-sales requests, and open support tickets. The operator console covers knowledge management, retrieval-augmented generation (RAG) evaluation, human review, and monitoring. Orders, shipments, warranties, and refunds use demo data. Refund requests never move money.

- The [server](server/README.md) uses Hono, LangGraph, Prisma, and PostgreSQL for JSON APIs, server-sent events (SSE), and background jobs.
- The [web client](client/README.md) uses Lit, lit-jsx, Tailwind CSS v4, and Vite. It calls the same-origin `/api` endpoint in development and production.
- The [knowledge and evaluation guide](server/data/README.md) maps source documents to their content types and explains how to check changes against the evaluation set.

## Quick start

Install Node.js 24.12 or later, pnpm 12 (the workspace pins 12.10.1), and PostgreSQL. Use Linux or macOS for background services, which rely on POSIX processes, signals, and `ps`. Run commands from the repository root.

```sh
pnpm install --frozen-lockfile
cp -n server/.env.example server/.env
```

Edit `server/.env` using the [configuration template](server/.env.example). Set `CHAT_BASE_URL`, `CHAT_MODEL`, and `CHAT_API_KEY` for a provider that supports tool calls. Update both PostgreSQL URLs with your role and database names. The following commands use the current PostgreSQL role. If the databases already exist, check the URLs and skip the corresponding `createdb` commands.

```sh
createdb yukino_agent2
createdb yukino_agent2_checkpoints
pnpm db:generate
pnpm db:migrate
pnpm kb:build
pnpm eval:check
pnpm dev
```

Open [chat](http://localhost:5173/) or the [operator console](http://localhost:5173/admin). Check the API with `curl -fsS http://127.0.0.1:8000/healthz`. To run the two development servers separately, use `pnpm server:dev` and `pnpm client:dev`. Press Ctrl+C to stop foreground processes, then run `pnpm dev:down` to stop the background Model Context Protocol (MCP) servers.

The first knowledge build makes text available for local BM25 search. For dense or hybrid search and review approvals, configure `EMBED_*` and run `pnpm kb:vectorize`. Reranking and tracing are optional. Restart affected processes after changing environment variables.

## Commands

| pnpm script                           | Purpose                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm tasks`                          | List backend tasks                                                          |
| `pnpm dev` / `pnpm dev:down`          | Start development services / stop background MCP servers                    |
| `pnpm start` / `pnpm start:prod`      | Run the API from source / from the production build                         |
| `pnpm build` / `pnpm preview`         | Build both packages / preview the client on port 4173                       |
| `pnpm db:status` / `pnpm db:validate` | Check migrations / validate the Prisma schema                               |
| `pnpm lint` / `pnpm lint:fix`         | Report ESLint errors only / apply available fixes                           |
| `pnpm format:check` / `pnpm format`   | Check formatting / apply Prettier                                           |
| `pnpm typecheck` / `pnpm test`        | Check types / run tests across both packages                                |
| `pnpm check` / `pnpm verify`          | Check formatting, lint, types, schema, and tests / also build both packages |

Backend tasks accept CLI names and pnpm aliases. Each command below generates a cost report for the past 14 days.

```sh
node server/main.ts cost-report --days 14
pnpm task cost-report --days 14
pnpm cost:report --days 14
```

## Testing

Set `TEST_DATABASE_URL` in your shell. Use a dedicated PostgreSQL test instance and a role with `CREATEDB` privileges. The suite creates temporary databases, applies the migrations, and removes the databases after testing. Keep production credentials, tracing settings, and Milvus endpoints out of the test environment.

```sh
export TEST_DATABASE_URL=postgresql://youruser@127.0.0.1:5432/postgres
pnpm test:client
pnpm test:server
pnpm verify
```

## Deployment and access

Serve the static files in `client/dist/` and run the API separately. See [deployment and troubleshooting](server/README.md#deployment-and-troubleshooting) for the files and permissions required by the server and its jobs. Workspace scripts leave Git identity, commits, and pushes to the developer.

**The console is intended for trusted operators on a single instance.** Set `API_PASSWORD` before binding to a non-loopback address. When exposing the API through a proxy, configure the password, TLS, and access controls even if the API listens locally. The shared account can run jobs and reset the knowledge base. The browser's `user_id` distinguishes demo conversations and provides no proof of identity.

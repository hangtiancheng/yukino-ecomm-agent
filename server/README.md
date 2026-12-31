# Yukino Ecomm server

Follow the [workspace guide](../README.md) to install dependencies, create databases, start the services, and run tests. Run the commands below from the repository root. Use `pnpm tasks` to list tasks and `pnpm task <name>` to pass arguments.

## Services and storage

- `pnpm server:dev` starts the local logistics and after-sales MCP servers, then runs the API in watch mode. Use `pnpm start` for the API alone. The API listens on `127.0.0.1:8000` by default. Service logs and job output live under `server/log/`.
- `pnpm mcp:up` and `pnpm mcp:down` manage the background servers on ports 8101 and 8102. Each exposes `/mcp` and a `/healthz` endpoint that lets the launcher verify its PID. The background launcher uses fixed ports. If you run `PORT=8111 pnpm mcp:logistics` separately, update the API's `MCP_LOGISTICS_URL` accordingly. The demo servers listen only on loopback.
- `DATABASE_URL` points to the application database for conversations, messages, tickets, knowledge chunks, reviews, and evaluations. Check the target with `pnpm db:status`, then apply committed migrations with `pnpm db:migrate`. Run `pnpm db:generate` after editing the [Prisma schema](prisma/schema.prisma). Reserve `pnpm db:push` for disposable development databases. Use `pnpm db:studio` to inspect data locally.
- `CHECKPOINTER_DB_URL` points to the database that LangGraph uses to continue conversations and resume interrupted tasks. Use only letters, digits, and underscores in its name. The service needs access to the instance's `postgres` maintenance database and permission to create the target database if it is missing. PostgresSaver creates its own tables. Back up and restore both databases to the same point in time.
- The [configuration loader](src/config.ts) reads `server/.env`. Process environment variables take precedence. Vitest skips this file and provisions temporary databases through the maintenance connection in `TEST_DATABASE_URL`.

## HTTP API

`GET /healthz` checks process liveness. Check each dependency separately. Setting `API_PASSWORD` enables HTTP Basic authentication for all `/api/*` routes with the username `yukino`. When deploying behind a proxy, forward the Authorization header and enable TLS. The API rejects browser requests marked as cross-site and limits request bodies to 512 KiB.

These examples assume a local API with no password. If authentication is enabled, add `-u yukino` to each curl command and enter the password when prompted.

```sh
curl -N http://127.0.0.1:8000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"user_id":"demo","message":"How much is shipping?"}'

curl -fsS http://127.0.0.1:8000/api/kb/search \
  -H 'Content-Type: application/json' \
  -d '{"q":"shipping fee","strategy":"bm25","top_k":5}'
```

Prefix each path below with `/api`. See [request schemas](src/api/schemas.ts) for payloads and field limits. Most errors include a JSON `detail` field. Authentication failures return a Basic challenge.

| Method and path                                                              | Behavior                                                                                                                                                                               |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST `/chat`, `/agent`                                                       | Send `user_id` and `message`. Include `conversation_id` to continue a conversation. Chat streams SSE. The agent returns JSON with the reply, route, tool calls, and interrupt details. |
| GET `/conversations?user_id=…`, `/conversations/:id/messages?user_id=…`      | List conversations by most recent update or read messages. Use the same user ID for both requests.                                                                                     |
| POST `/actions/resume`                                                       | Send `conversation_id` and exactly one of `order_id` or a boolean `confirmed`. The value must match the pending action.                                                                |
| POST `/actions/create-ticket`, `/actions/create-refund`                      | Register a ticket or refund request for an existing conversation. Refunds require an order belonging to the conversation's user.                                                       |
| POST `/feedback`, `/extract`                                                 | Log positive ratings or add negative feedback to the low-confidence queue. Extraction takes a `text` field.                                                                            |
| GET `/kb/overview`, `/kb/staging`                                            | Inspect source files, chunk status, vector counts, and candidate answers. Staging returns up to 200 rows per status.                                                                   |
| POST `/kb/preview`, `/kb/ingest`, `/kb/vectorize`, `/kb/search`              | Preview, deduplicate and store, embed, or search content. Manual input allows up to 40,000 characters. Search accepts `top_k` from 1 to 20.                                            |
| POST `/kb/staging/approve`, `/kb/staging/reject`                             | Send up to 100 entries in `ids`. If any item is no longer pending, the batch returns 409.                                                                                              |
| GET `/review/queue`, `/review/:id`                                           | Inspect low-confidence questions, suggested answers, and sources.                                                                                                                      |
| POST `/review/:id/approve`, `/review/:id/reject`                             | Approval requires `approved_answer`. Repeated decisions return 409.                                                                                                                    |
| GET `/admin/overview`, `/admin/jobs`, `/jobs`, `/jobs/:name`                 | Read summary metrics, registered jobs, and recent log output.                                                                                                                          |
| POST `/jobs/:name`, `/jobs/:name/stop`                                       | Start or stop a [registered job](src/core/jobs.ts). The server supplies the command arguments.                                                                                         |
| GET `/rag-eval/overview`, `/rag-eval/faith-cases`, `/observability/overview` | Compare retrieval strategies and inspect faithfulness cases, costs, and trends.                                                                                                        |
| POST `/rag-eval/faith-cases/:id/status`                                      | Send `status` and an optional `resolution`. Valid states are `unresolved`, `resolved`, and `dismissed`.                                                                                |

### Reading an SSE response

Separate frames on blank lines and join the `data` lines within each frame. Text arrives as `{"delta":"…"}`. JSON event frames use the `event` field with values `tool`, `citations`, `actions`, `interrupt`, or `done`. Save the conversation ID from `done` or `interrupt`.

A successful stream ends with `data: [DONE]`. Errors after the HTTP response begins use the SSE field `event: error` and a JSON `message`. If the stream ends without the completion marker, refresh the conversation and check what was saved before retrying a ticket request.

## Knowledge base lifecycle

1. **Build or update documents.** Follow the [source guide](data/README.md), inspect the result with `pnpm kb:preview`, and run `pnpm kb:build` to import missing documents. Use `pnpm kb:repatch` to update or add sections. It matches chunks by type, heading path, and position within the section. It preserves database-only rows, so check for obsolete sections after renaming headings.
2. **Generate embeddings.** Run `pnpm kb:vectorize` to send pending chunks to an OpenAI-compatible embedding provider. Manual ingestion embeds newly added chunks by default. Send `vectorize: false` to store text alone. If embedding fails after ingestion, fix the upstream service and rerun vectorization.
3. **Review candidate answers.** `pnpm seed:conv` creates missing example conversations for seed-u1 and seed-u2. `pnpm kb:mine` extracts candidate answers. `pnpm flywheel` groups low-confidence questions. Approval updates the review state, inserts knowledge, and generates embeddings within a database transaction. An embedding failure rolls back the transaction. If cleanup of external vectors fails, check the IDs in the logs.
4. **Back up data and pause writes before resetting.** `pnpm kb:reset` removes current chunks, the selected external collection, and unapproved staging records. It restores approved review and mining answers as pending chunks. Back up manual imports separately. Run `pnpm kb:build`, restore manual imports, then run `pnpm kb:vectorize` and `pnpm eval:check`.

### Retrieval and Milvus

When `MILVUS_URI` is empty, the server computes BM25 scores and cosine similarity in process using text and embeddings stored in PostgreSQL. Search falls back to BM25 without an embedding key. Hybrid retrieval keeps the fused order when reranking is disabled. Before comparing all four strategies, verify both upstreams so fallback results do not distort the comparison.

For Milvus Standalone, the launcher prefers an RPM or DEB installation with `milvus.service` and supports [Docker Compose](deploy/milvus/docker-compose.yml) as a fallback.

1. Run `pnpm milvus:up` to detect the installation, start it, and wait for the health check on port 9091.
2. Set `MILVUS_URI=http://127.0.0.1:19530`. Configure `MILVUS_TOKEN` for secured instances and choose a dedicated `MILVUS_COLLECTION` as needed.
3. Restart the API and run `pnpm kb:vectorize`. Use `pnpm smoke:milvus` to verify dense, BM25, and hybrid retrieval in a temporary collection.
4. Stop the service with `pnpm milvus:down` when finished.

With Milvus enabled, the official Node SDK sends retrieval requests to Milvus as the authoritative vector store. The first batch determines the collection's vector dimension. The collection uses Strong consistency and a COSINE/AUTOINDEX dense index. The analyzer-enabled `text` field contains the category, questions, and answer. A BM25 Function derives the `sparse` field for the sparse inverted index. Milvus performs reciprocal rank fusion (RRF) for hybrid queries.

The server reports Milvus failures. Before changing vector dimensions, switching external collections, or replacing a dense-only schema, verify backups and follow the reset procedure above. PostgreSQL and Milvus do not share a distributed transaction.

## Evaluation and tracing

| Task                                                                                           | Requirements and results                                                                                                                                     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `eval-check`, `smoke-interrupt`                                                                | Validate evidence references for 300 evaluation questions against the built knowledge base, or exercise interrupt and resume with an in-memory checkpointer. |
| `smoke-embed`, `smoke-rerank`, `smoke-toolcall`, `smoke-langgraph`                             | Check embeddings, reranking, tool calls, or model streaming with an in-memory checkpointer.                                                                  |
| `smoke-bm25`, `smoke-rag`                                                                      | Both require a vectorized knowledge base and an embedding provider. The RAG check also tests reranking.                                                      |
| `eval-rag`, `eval-retrieval`, `eval-judge`, `eval-flywheel`                                    | Evaluate retrieval and answers or record trends. Use `pnpm eval:rag --skip-gen` to skip generation.                                                          |
| `eval-agent`, `eval-intent`, `eval-workflow`, `eval-mcp`, `eval-extract`                       | Start the API and relevant MCP servers first. Use a test instance because these tasks can write conversations, tickets, and audit records.                   |
| `eval-intent2`, `eval-context`, `eval-coref`, `eval-expand`, `eval-mining`, `flywheel-samples` | Check classification, context, rewriting, and knowledge mining. Model calls may incur charges.                                                               |
| `calibrate-confidence`, `cost-report`                                                          | Generate a threshold scan or a usage report from Langfuse traces. Cost reports cover the past seven days by default.                                         |

Reports go to `server/data/rag/reports/` and `server/data/observability/reports/`. Run `pnpm langfuse:up` to start the local [Langfuse stack](deploy/langfuse/docker-compose.yml). Follow the startup instructions to set `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and `LANGFUSE_BASE_URL`, then restart the API. Compose uses `LANGFUSE_DATABASE_URL` for the tracing stack. Use the preset credentials only for local development. Conversations and tool arguments can contain private data. Check where traces go and how long they are retained before enabling tracing. `pnpm langfuse:down` preserves the volumes.

## Deployment and troubleshooting

- Apply migrations and build both packages before starting MCP and `pnpm start:prod`. Keep `server/dist/`, the server dependencies, and `server/package.json`. For admin jobs, retain `main.ts`, `scripts/`, `src/`, `generated/`, `tests/data/`, and `data/kb/` under `server/`. Allow writes to the log and report directories.
- Each instance serializes turns for a conversation and tracks jobs in memory. Before scaling to multiple instances, add shared locking, a durable job queue, and per-user authorization. Check running jobs before restarting. Stopping a job leaves completed writes in place.
- On 409, refresh the conversation or review queue. On 502 or 503, inspect the logs, database, provider settings, and vector store. With Milvus enabled, compare the number of completed chunks with the collection row count. Equal counts alone cannot verify content.
- If the context budget is too small, set `MODEL_CONTEXT_WINDOW` to the model's actual capacity. Check the output limit, maximum tool result length, and agent step limit. Input limits use token estimates. See [configuration](src/config.ts) and [budget calculations](src/core/budget.ts) for advanced settings.

# Yukino Ecomm web client

The client uses Lit, `@yukino.js/lit-jsx`, Tailwind CSS v4, and Vite. The browser renders every page using the [route table](app/routes.tsx).

## Development and builds

Follow the [quick start](../README.md#quick-start) to install dependencies and configure the API. Run `pnpm dev` from the repository root to start the client, API, and MCP servers. Use `pnpm client:dev` to start the client alone.

Vite serves the app at <http://localhost:5173/> and proxies `/api` to `http://127.0.0.1:8000`. Set `BACKEND_URL` in the process that starts Vite to use another backend.

```sh
BACKEND_URL=http://127.0.0.1:8080 pnpm client:dev
pnpm -C client typecheck
pnpm test:client
pnpm client:build
pnpm preview
```

The preview server listens on `127.0.0.1:4173` by default. In production, serve `client/dist/` at the site root. Serve static assets directly and fall back to `index.html` for browser routes. Proxy `/api/*` to the API, forward the Authorization header, and disable buffering for SSE. Keep API keys, database URLs, and the operator password out of the browser bundle.

## Routes

| Path             | Features                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `/`              | Streaming chat, conversation history, tool progress, citations, order selection, ticket confirmation, and feedback                    |
| `/admin`         | Operator dashboard and background jobs                                                                                                |
| `/kb`            | Document preview, ingestion, vectorization, search, and review of mined answers                                                       |
| `/rag-eval`      | Retrieval metrics and answer faithfulness cases                                                                                       |
| `/review`        | Low-confidence questions. The default view shows pending items. Use `?status=approved` for approved items or `?status=` for all items |
| `/observability` | Costs, confidence thresholds, and evaluation trends                                                                                   |
| Other paths      | 404 page                                                                                                                              |

## Component conventions

- [LightElement](app/lib/light-element.ts) renders into the light DOM. Prefer Tailwind utilities for layout and responsive behavior. Keep design tokens, animations, and element defaults in [app.css](app/app.css). Define custom elements' default display rules in the base layer so responsive utilities can override them.
- [DataLoaderElement](app/lib/page-element.tsx) manages loading and refreshes. Late responses from older requests must never overwrite newer data. Chart components load Chart.js when connected and release charts and theme listeners when disconnected.
- The [chat page](app/routes/chat.tsx) manages the current conversation and input. Events and refs keep the caret stable while typing. When browser storage is unavailable, session state lasts for the current page. The user ID is a local demo identifier.
- The [SSE parser](app/lib/sse.ts) handles UTF-8 characters split across chunks, multiline data, error events, and incomplete streams. See the [HTTP API](../server/README.md#http-api) for the event format.
- [Theme controls](app/lib/theme.ts) toggle `.dark` on the document root. Icons use local Lucide SVGs. See the [animation inventory](public/lottie/README.md) for asset maintenance.

## Mobile regression checks

1. Visit every route at viewport widths of 320, 390, 768, and 1400 pixels. Check the history drawer, message field, on-screen keyboard, and device safe areas.
2. With a Chinese input method active, press Enter to select a candidate. Confirm that this leaves the message unsent.
3. Try long order IDs, links, and error messages. Horizontal scrolling should stay inside table and chart containers.
4. Check light and dark themes, reduced motion, dialog dismissal, and browser back navigation.
5. Slow down or interrupt a reply. Confirm that errors are visible and the send button becomes available again.

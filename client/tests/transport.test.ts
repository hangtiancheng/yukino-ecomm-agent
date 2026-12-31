import assert from "node:assert/strict";
import test from "node:test";

import { api, jsonPost } from "../app/lib/api.ts";
import { readSSEStream } from "../app/lib/sse.ts";

await test("chat frames survive split UTF-8, CRLF, comments and multiline data", async () => {
  const stream =
    ': ping\r\n\r\ndata: {"delta":\r\ndata: "雪"}\r\n\r\ndata: {"event":"done","conversation_id":42}\n\ndata: [DONE]\n\n';
  let canceled = false;
  const response = new Response(
    new ReadableStream({
      start(controller) {
        for (const byte of new TextEncoder().encode(stream)) {
          controller.enqueue(Uint8Array.of(byte));
        }
      },
      cancel() {
        canceled = true;
      },
    }),
  );
  const received: (string | number)[] = [];
  await readSSEStream(response, {
    delta: (value) => received.push(value),
    done: (id) => received.push(id),
  });
  assert.deepEqual(received, ["雪", 42]);
  assert.equal(canceled, true);
  assert.equal(response.body?.locked, false);
});

await test("the client reports stream interruption and server errors", async () => {
  await assert.rejects(
    readSSEStream(new Response('data: {"delta":"partial"}\n\n'), {}),
    /interrupted/,
  );
  await assert.rejects(
    readSSEStream(
      new Response('event: error\ndata: {"message":"Retry later"}\n\n'),
      {},
    ),
    /Retry later/,
  );
  await assert.rejects(
    readSSEStream(Response.json({ detail: "Too long" }, { status: 400 }), {}),
    /Too long/,
  );
});

await test("API helpers reject HTML fallbacks and preserve error details", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", () =>
    Promise.resolve(new Response("<html>")),
  );
  await assert.rejects(api("/api/jobs"), /JSON/);
  fetchMock.mock.mockImplementation(() =>
    Promise.resolve(Response.json({ detail: "Invalid user" }, { status: 400 })),
  );
  await assert.rejects(api("/api/chat", jsonPost({})), /Invalid user/);
  assert.equal(jsonPost(false).body, "false");
});

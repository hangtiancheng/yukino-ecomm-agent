import { describe, expect, it } from "vitest";

import { normalizeOrderId } from "#/api/schemas.ts";
import { createApp } from "#/server.ts";

const app = createApp();

describe("backend API contracts", () => {
  it("rejects malformed staging limits before querying the database", async () => {
    const response = await app.request("/api/kb/staging?limit=abc");

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      detail: "limit must be a positive integer",
    });
  });

  it("normalizes no-order placeholders", () => {
    expect(normalizeOrderId("none")).toBeNull();
    expect(normalizeOrderId("无")).toBeNull();
    expect(normalizeOrderId(" A-100 ")).toBe("A-100");
  });
});

it("rejects inherited names and malformed IDs without hitting storage", async () => {
  for (const path of ["/api/jobs/constructor", "/api/jobs/__proto__"]) {
    expect((await app.request(path)).status).toBe(404);
  }
  for (const id of ["1e2", "0x10", "2147483648"]) {
    expect(
      (await app.request(`/api/conversations/${id}/messages`)).status,
    ).toBe(400);
  }
});
it("uses the same token budget for agent and extraction", async () => {
  const message = "x".repeat(30000);
  for (const path of ["agent", "extract"]) {
    const r = await app.request("/api/" + path, {
      method: "POST",
      body: JSON.stringify({ user_id: "u", text: message, message }),
    });
    expect(r.status).toBe(400);
    expect(await r.text()).toContain("too long");
  }
});
it("requires credentials when configured and blocks cross-site requests", async () => {
  const { settings } = await import("#/config.ts");
  const prev = settings.apiPassword;
  settings.apiPassword = "example";
  try {
    const secured = createApp();
    expect((await secured.request("/healthz")).status).toBe(200);
    const denied = await secured.request("/api/jobs");
    expect(denied.status).toBe(401);
    expect(denied.headers.get("www-authenticate")).toContain("Basic");
    const headers = { authorization: "Basic " + btoa("yukino:example") };
    expect((await secured.request("/api/jobs", { headers })).status).toBe(200);
    expect(
      (
        await secured.request("/api/jobs", {
          headers: { ...headers, "sec-fetch-site": "cross-site" },
        })
      ).status,
    ).toBe(403);
  } finally {
    settings.apiPassword = prev;
  }
});

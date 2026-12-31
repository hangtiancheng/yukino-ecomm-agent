import type { ActionItem, Citation, InterruptFrame } from "./types";

type SseFrame =
  | { event: "tool"; name: string }
  | { event: "citations"; items: Citation[] }
  | { event: "interrupt" }
  | { event: "actions"; items: ActionItem[] }
  | { event: "done"; conversation_id: number }
  | { delta: string };

export interface SseHandlers {
  delta?: (d: string) => void;
  tool?: (name: string) => void;
  citations?: (items: Citation[]) => void;
  actions?: (items: ActionItem[]) => void;
  interrupt?: (data: InterruptFrame) => void;
  done?: (conversationId: number) => void;
}

export async function readSSEStream(
  resp: Response,
  on: SseHandlers,
): Promise<void> {
  if (!resp.ok || !resp.body) {
    const body: unknown = await resp.json().catch(() => null);
    throw new Error(
      body && typeof body === "object" && "detail" in body
        ? String(body.detail)
        : `Chat unavailable (HTTP ${resp.status})`,
    );
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        throw new Error("Reply interrupted. Please retry.");
      }
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const lines = frame.split(/\r?\n/);
        const payload = lines
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart())
          .join("\n");
        if (lines.some((line) => /^event:\s*error$/.test(line))) {
          const body: unknown = JSON.parse(payload || "{}");
          throw new Error(
            body && typeof body === "object" && "message" in body
              ? String(body.message)
              : "Reply failed. Please retry.",
          );
        }
        if (!payload) {
          continue;
        }
        if (payload === "[DONE]") {
          return;
        }
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- runtime boundary funnel
        const data = JSON.parse(payload) as SseFrame & InterruptFrame;
        if ("event" in data) {
          if (data.event === "tool") {
            on.tool?.(data.name);
          } else if (data.event === "citations") {
            on.citations?.(data.items ?? []);
          } else if (data.event === "interrupt") {
            on.interrupt?.(data);
          } else if (data.event === "actions") {
            on.actions?.(data.items ?? []);
          } else if (data.event === "done") {
            on.done?.(data.conversation_id);
          }
        } else if ("delta" in data && data.delta !== undefined) {
          on.delta?.(data.delta);
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

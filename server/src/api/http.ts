import { HumanMessage } from "@langchain/core/messages";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ZodType } from "zod";

import { settings } from "#/config.ts";
import { countTokens, tokensToChars } from "#/core/memory.ts";

export function checkInputBudget(text: string): void {
  if (countTokens([new HumanMessage(text)]) > settings.maxUserInputTokens) {
    throw new HTTPException(400, {
      message: `This message is too long (about ${tokensToChars(settings.maxUserInputTokens)} characters maximum). Please split it into shorter messages.`,
    });
  }
}

export async function parseJsonBody<T>(
  c: Context,
  schema: ZodType<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HTTPException(400, { message: "Request body is not valid JSON" });
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first?.path.length ? `(${first.path.join(".")})` : "";
    throw new HTTPException(400, {
      message: `${first?.message ?? "Invalid parameters"}${where}`,
    });
  }
  return parsed.data;
}

export function parseQuery<T>(c: Context, schema: ZodType<T>): T {
  const parsed = schema.safeParse(c.req.query());
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new HTTPException(400, {
      message: first?.message ?? "Invalid parameters",
    });
  }
  return parsed.data;
}

export function parseParamInt(value: string | undefined, name: string): number {
  const parsed = Number(value);
  if (!value || !/^[1-9]\d*$/.test(value) || parsed > 2_147_483_647) {
    throw new HTTPException(400, {
      message: `${name} must be a positive integer`,
    });
  }
  return parsed;
}

export function apiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (settings.apiPassword) {
    headers.authorization =
      "Basic " +
      Buffer.from("yukino:" + settings.apiPassword).toString("base64");
  }
  return headers;
}

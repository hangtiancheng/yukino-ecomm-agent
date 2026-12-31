import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";

import { decide } from "./approval.ts";
import { parseJsonBody, parseParamInt } from "./http.ts";
import { approveRequestSchema } from "./schemas.ts";

import { parseJson } from "#/db/json.ts";
import * as repository from "#/db/repository.ts";
import { approvedReviewChunk } from "#/kb/documents.ts";
import { childLogger } from "#/logger.ts";

const log = childLogger("api.review");
export const reviewRouter = new Hono();

interface ReviewItemViewInput {
  id: number;
  normalizedQuestion: string;
  aiSuggestedAnswer: string | null;
  occurrenceCount: number;
  reviewStatus: string;
  createdAt: Date;
}

function itemOut(r: ReviewItemViewInput): Record<string, unknown> {
  return {
    id: r.id,
    normalized_question: r.normalizedQuestion,
    ai_suggested_answer: r.aiSuggestedAnswer,
    occurrence_count: r.occurrenceCount,
    review_status: r.reviewStatus,
    created_at: r.createdAt.toISOString(),
  };
}

reviewRouter.get("/api/review/queue", async (c) => {
  const status = c.req.query("status") ?? null;
  const rows = await repository.listReviewQueue(status);
  return c.json({ items: rows.map((r) => itemOut(r)) });
});

reviewRouter.get("/api/review/:review_id", async (c) => {
  const reviewId = parseParamInt(c.req.param("review_id"), "review_id");
  const detail = await repository.getReviewDetail(reviewId);
  if (detail === null) {
    throw new HTTPException(404, { message: "Knowledge gap not found" });
  }
  const { item, raws } = detail;
  return c.json({
    ...itemOut(item),
    approved_answer: item.approvedAnswer,
    raws: raws.map((r) => ({
      raw_question: r.rawQuestion,
      source: r.source,
      reason: r.reason,
      created_at: r.createdAt.toISOString(),
      retrieved_chunks: parseJson(r.retrievedChunks),
    })),
  });
});

reviewRouter.post("/api/review/:review_id/approve", async (c) => {
  const reviewId = parseParamInt(c.req.param("review_id"), "review_id");
  const req = await parseJsonBody(c, approveRequestSchema);
  const detail = await repository.getReviewDetail(reviewId);
  if (detail === null) {
    throw new HTTPException(404, { message: "Knowledge gap not found" });
  }
  const { item } = detail;
  if (item.reviewStatus !== "pending_review") {
    throw new HTTPException(409, {
      message: `Current status is "${item.reviewStatus}"; it cannot be reviewed again`,
    });
  }

  const chunk = approvedReviewChunk(
    item.normalizedQuestion,
    req.approved_answer,
  );
  const chunkIds = await decide(
    (tx) =>
      repository.updateReviewStatus(
        reviewId,
        "approved",
        req.approved_answer,
        tx,
      ),
    [chunk],
  );
  log.info(
    { review: reviewId, chunks: chunkIds },
    "review approved and vectorized",
  );
  return c.json({ ok: true, chunk_ids: chunkIds });
});

reviewRouter.post("/api/review/:review_id/reject", async (c) => {
  const reviewId = parseParamInt(c.req.param("review_id"), "review_id");
  if (!(await repository.updateReviewStatus(reviewId, "rejected"))) {
    const detail = await repository.getReviewDetail(reviewId);
    if (detail === null) {
      throw new HTTPException(404, { message: "Knowledge gap not found" });
    }
    throw new HTTPException(409, {
      message: "Only pending-review items can be rejected",
    });
  }
  return c.json({ ok: true });
});

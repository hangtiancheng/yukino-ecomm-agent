import { randomUUID } from "node:crypto";

import { z } from "zod";

import { prisma } from "./client.ts";
import { numberArraySchema, parseWith, toJson } from "./json.ts";

import { settings } from "#/config.ts";
import type { Prisma } from "#generated/prisma/client.ts";

export type Transaction = Prisma.TransactionClient;

const metricRecordSchema = z.record(z.string(), z.number());

function genTicketNo(): string {
  return `T${Date.now()}-${randomUUID()}`;
}

export interface AppendMessageOptions {
  content?: string | null;
  toolCalls?: unknown;
  toolCallId?: string | null;
}

export async function createConversation(userId: string): Promise<number> {
  const conv = await prisma.conversation.create({ data: { userId } });
  return conv.id;
}

export async function getConversation(conversationId: number) {
  return prisma.conversation.findUnique({ where: { id: conversationId } });
}

export async function appendMessage(
  conversationId: number,
  role: string,
  options: AppendMessageOptions = {},
): Promise<number> {
  const [msg] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId,
        role,
        content: options.content ?? null,
        toolCalls: toJson(options.toolCalls),
        toolCallId: options.toolCallId ?? null,
      },
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    }),
  ]);
  return msg.id;
}

export async function listMessages(conversationId: number) {
  return prisma.message.findMany({
    where: { conversationId },
    orderBy: { id: "asc" },
  });
}

export async function createTicket(
  conversationId: number,
  description: string,
  ticketType: string,
): Promise<string> {
  const ticketNo = genTicketNo();
  await prisma.$transaction(async (tx) => {
    await tx.conversation.update({
      where: { id: conversationId },
      data: { status: "transferred" },
    });
    await tx.ticket.create({
      data: { ticketNo, conversationId, description, ticketType },
    });
  });
  return ticketNo;
}

export interface ConversationListItem {
  id: number;
  status: string;
  preview: string;
  has_summary: boolean;
  updated_at: string;
}

export async function listConversations(
  userId: string,
  limit = 50,
): Promise<ConversationListItem[]> {
  const convs = await prisma.conversation.findMany({
    where: { userId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit,
    include: {
      messages: {
        where: { role: "user" },
        orderBy: { id: "asc" },
        take: 1,
        select: { content: true },
      },
    },
  });
  return convs.map((c) => ({
    id: c.id,
    status: c.status,
    preview: (c.messages[0]?.content ?? "(empty conversation)").slice(0, 40),
    has_summary: Boolean(c.summary),
    updated_at: c.updatedAt.toISOString(),
  }));
}

export async function countMessagesAfter(
  conversationId: number,
  afterId: number | null,
): Promise<number> {
  return prisma.message.count({
    where: { conversationId, ...(afterId ? { id: { gt: afterId } } : {}) },
  });
}

export async function listDialogMessages(conversationId: number) {
  return prisma.message.findMany({
    where: { conversationId, role: { in: ["user", "assistant"] } },
    orderBy: { id: "asc" },
  });
}

export async function updateConversationSummary(
  conversationId: number,
  summary: string,
  uptoMsgId: number,
): Promise<void> {
  await prisma.conversation.updateMany({
    where: { id: conversationId },
    data: { summary, summaryUptoMsgId: uptoMsgId },
  });
}

export async function updateLayer1From(
  conversationId: number,
  msgId: number,
): Promise<void> {
  await prisma.conversation.updateMany({
    where: { id: conversationId },
    data: { layer1FromMsgId: msgId },
  });
}

export async function appendSummarySegment(
  conversationId: number,
  fromMsgId: number,
  uptoMsgId: number,
  content: string,
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    // Serialize writers and discard stale summaries produced by a slower worker.
    const claim = await tx.conversation.updateMany({
      where: {
        id: conversationId,
        OR: [
          { summaryUptoMsgId: null },
          { summaryUptoMsgId: { lt: fromMsgId } },
        ],
      },
      data: { summaryUptoMsgId: uptoMsgId },
    });
    if (!claim.count) {
      throw new Error(
        "Summary range already processed or conversation missing",
      );
    }
    const keep = settings.summaryInjectSegments - 1;
    const prev = await tx.conversationSummary.findMany({
      where: { conversationId },
      orderBy: { seq: "desc" },
      take: Math.max(keep, 1),
      select: { seq: true, content: true },
    });
    const seq = (prev[0]?.seq ?? 0) + 1;
    const summary = [
      ...prev
        .slice(0, keep)
        .map((r) => r.content)
        .reverse(),
      content,
    ].join("\n");
    await tx.conversationSummary.create({
      data: { conversationId, seq, fromMsgId, uptoMsgId, content },
    });
    await tx.conversation.update({
      where: { id: conversationId },
      data: { summary },
    });
    return seq;
  });
}

export async function listSummarySegments(
  conversationId: number,
  limit?: number,
): Promise<string[]> {
  const n = limit ?? settings.summaryInjectSegments;
  const rows = await prisma.conversationSummary.findMany({
    where: { conversationId },
    orderBy: { seq: "desc" },
    take: n,
    select: { content: true },
  });
  return rows.map((r) => r.content).reverse();
}

export interface InsertChunkInput {
  category: string;
  questions: string;
  answer: string;
  sectionPath?: string | null;
  contentType?: string | null;
  isKeyClause?: number;
}

export async function insertKnowledgeChunks(
  inputs: InsertChunkInput[],
  transaction?: Transaction,
): Promise<number[]> {
  const insert = async (tx: Transaction) => {
    const ids: number[] = [];
    for (const input of inputs) {
      const row = await tx.knowledgeChunk.create({
        data: {
          category: input.category,
          questions: input.questions,
          answer: input.answer,
          sectionPath: input.sectionPath ?? null,
          contentType: input.contentType ?? null,
          isKeyClause: input.isKeyClause ?? 0,
        },
      });
      ids.push(row.id);
    }
    for (let index = 0; index < ids.length; index += 1) {
      await tx.knowledgeChunk.update({
        where: { id: ids[index] },
        data: {
          prevChunkId: index > 0 ? ids[index - 1] : null,
          nextChunkId: index < ids.length - 1 ? ids[index + 1] : null,
        },
      });
    }
    return ids;
  };
  return transaction ? insert(transaction) : prisma.$transaction(insert);
}

export async function listChunksForVectorization(
  useExternalStore: boolean,
  embeddingModel: string,
  ids?: number[],
  tx: Transaction = prisma,
) {
  return tx.knowledgeChunk.findMany({
    where: {
      ...(ids ? { id: { in: ids } } : {}),
      OR: [
        { vectorizeStatus: "pending" },
        { embeddingModel: null },
        { embeddingModel: { not: embeddingModel } },
        useExternalStore ? { embedding: { not: null } } : { embedding: null },
      ],
    },
    orderBy: { id: "asc" },
  });
}

export async function markChunkVectorized(
  chunkId: number,
  vectorId: string,
  embedding: number[],
  embeddingModel: string,
  tx: Transaction = prisma,
  expected?: { questions: string; answer: string },
): Promise<void> {
  await tx.knowledgeChunk.update({
    where: {
      id: chunkId,
      ...(expected
        ? { questions: expected.questions, answer: expected.answer }
        : {}),
    },
    data: {
      vectorId,
      vectorizeStatus: "done",
      embedding: toJson(embedding),
      embeddingModel,
    },
  });
}

export async function markChunkVectorizedExternal(
  chunkId: number,
  vectorId: string,
  embeddingModel: string,
  tx: Transaction = prisma,
  expected?: { questions: string; answer: string },
): Promise<void> {
  await tx.knowledgeChunk.update({
    where: {
      id: chunkId,
      ...(expected
        ? { questions: expected.questions, answer: expected.answer }
        : {}),
    },
    data: {
      vectorId,
      vectorizeStatus: "done",
      embedding: null,
      embeddingModel,
    },
  });
}

export async function listChunksByContentTypes(contentTypes: Iterable<string>) {
  return prisma.knowledgeChunk.findMany({
    where: { contentType: { in: [...contentTypes] } },
    orderBy: { id: "asc" },
  });
}

export interface RependChunkInput {
  isKeyClause?: number;
  category?: string;
  id: number;
  questions: string;
  answer: string;
}

export async function rependChunkTexts(
  chunks: RependChunkInput[],
): Promise<void> {
  await prisma.$transaction(
    chunks.map((chunk) =>
      prisma.knowledgeChunk.update({
        where: { id: chunk.id },
        data: {
          questions: chunk.questions,
          answer: chunk.answer,
          ...(chunk.isKeyClause === undefined
            ? {}
            : { isKeyClause: chunk.isKeyClause }),
          ...(chunk.category === undefined ? {} : { category: chunk.category }),
          vectorizeStatus: "pending",
          embedding: null,
          embeddingModel: null,
          vectorId: null,
        },
      }),
    ),
  );
}

export async function countChunksByStatus(status: string): Promise<number> {
  return prisma.knowledgeChunk.count({ where: { vectorizeStatus: status } });
}

export async function listAllQuestions(): Promise<string[]> {
  const rows = await prisma.knowledgeChunk.findMany({
    select: { questions: true },
  });
  return rows.map((r) => r.questions);
}

export async function countChunksByContentTypes(
  contentTypes: Iterable<string>,
): Promise<number> {
  return prisma.knowledgeChunk.count({
    where: { contentType: { in: [...contentTypes] } },
  });
}

export interface KnowledgeStats {
  total: number;
  pending: number;
  done: number;
  by_content_type: Record<string, number>;
  key_clause: number;
}

export async function knowledgeStats(): Promise<KnowledgeStats> {
  const [total, statusRows, typeRows, keyClause] = await Promise.all([
    prisma.knowledgeChunk.count(),
    prisma.knowledgeChunk.groupBy({
      by: ["vectorizeStatus"],
      _count: { _all: true },
    }),
    prisma.knowledgeChunk.groupBy({
      by: ["contentType"],
      _count: { _all: true },
    }),
    prisma.knowledgeChunk.count({ where: { isKeyClause: 1 } }),
  ]);
  const byStatus = Object.fromEntries(
    statusRows.map((r) => [r.vectorizeStatus, r._count._all]),
  );
  const byType = Object.fromEntries(
    typeRows.map((r) => [r.contentType ?? "untagged", r._count._all]),
  );
  return {
    total,
    pending: byStatus.pending ?? 0,
    done: byStatus.done ?? 0,
    by_content_type: byType,
    key_clause: keyClause,
  };
}

export async function listRecentChunks(limit = 20) {
  return prisma.knowledgeChunk.findMany({
    orderBy: { id: "desc" },
    take: limit,
  });
}

export async function listChunkPairs(
  tx: Transaction = prisma,
): Promise<[string, string][]> {
  const rows = await tx.knowledgeChunk.findMany({
    select: { questions: true, answer: true },
  });
  return rows.map((r) => [r.questions, r.answer]);
}

export interface VectorizedChunk {
  id: number;
  question: string;
  answer: string;
  section_path: string;
  content_type: string;
  category: string;
  embedding: number[];
}

export async function knowledgeRevision(): Promise<string> {
  const result = await prisma.knowledgeChunk.aggregate({
    _count: { _all: true },
    _max: { id: true, updatedAt: true },
  });
  return `${result._count._all}:${result._max.id ?? 0}:${result._max.updatedAt?.getTime() ?? 0}`;
}

function toSearchChunk(row: {
  id: number;
  questions: string;
  answer: string;
  sectionPath: string | null;
  contentType: string | null;
  category: string;
  embedding: string | null;
}): VectorizedChunk {
  return {
    id: row.id,
    question: row.questions,
    answer: row.answer,
    section_path: row.sectionPath ?? "",
    content_type: row.contentType ?? "",
    category: row.category,
    embedding: parseWith(numberArraySchema, row.embedding) ?? [],
  };
}

export async function listVectorizedChunks(): Promise<VectorizedChunk[]> {
  const rows = await prisma.knowledgeChunk.findMany({
    where: { vectorizeStatus: "done" },
    orderBy: { id: "asc" },
  });
  return rows.map(toSearchChunk);
}

export async function listChunksForSearch(): Promise<VectorizedChunk[]> {
  const rows = await prisma.knowledgeChunk.findMany({
    orderBy: { id: "asc" },
  });
  return rows.map(toSearchChunk);
}

export interface StagingStats {
  counts: { extracted: number; kept: number; discarded: number };
  total: number;
  batches: number;
  latest_batch: string | null;
}

export async function stagingStats(): Promise<StagingStats> {
  const rows = await prisma.qaExtractionStaging.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const counts = Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
  const batches = await prisma.qaExtractionStaging.findMany({
    distinct: ["batchNo"],
    select: { batchNo: true },
  });
  const latest = await prisma.qaExtractionStaging.findFirst({
    orderBy: { id: "desc" },
    select: { batchNo: true },
  });
  return {
    counts: {
      extracted: counts.extracted ?? 0,
      kept: counts.kept ?? 0,
      discarded: counts.discarded ?? 0,
    },
    total: Object.values(counts).reduce((a, b) => a + b, 0),
    batches: batches.length,
    latest_batch: latest?.batchNo ?? null,
  };
}

export async function insertStaging(
  batchNo: string,
  sourceRef: string | null,
  question: string,
  answer: string,
): Promise<number> {
  const row = await prisma.qaExtractionStaging.create({
    data: { batchNo, sourceRef, question, answer },
  });
  return row.id;
}

export async function listStagingByStatus(status: string, limit?: number) {
  return prisma.qaExtractionStaging.findMany({
    ...(limit === undefined ? {} : { take: limit }),
    where: { status },
    orderBy: { id: "asc" },
  });
}

export async function listStagingByIds(
  ids: number[],
  status: string | null = null,
) {
  if (ids.length === 0) {
    return [];
  }
  return prisma.qaExtractionStaging.findMany({
    where: { id: { in: ids }, ...(status ? { status } : {}) },
    orderBy: { id: "asc" },
  });
}

export async function setStagingStatus(
  ids: number[],
  status: string,
): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  await prisma.qaExtractionStaging.updateMany({
    where: { id: { in: ids } },
    data: { status },
  });
}

export async function insertLowConfidence(
  conversationId: number | null,
  rawQuestion: string,
  source: string,
  reason: string | null,
  retrievedChunks?: unknown,
): Promise<number> {
  const row = await prisma.lowConfidenceQuestion.create({
    data: {
      conversationId,
      rawQuestion,
      source,
      reason,
      retrievedChunks:
        retrievedChunks === undefined ? null : toJson(retrievedChunks),
    },
  });
  return row.id;
}

export async function listConversationsWithMessages() {
  return prisma.conversation.findMany({
    orderBy: { id: "asc" },
    select: {
      id: true,
      messages: {
        orderBy: { id: "asc" },
        where: { role: { in: ["user", "assistant"] } },
      },
    },
  });
}

export async function fetchUnmatchedLowConf(limit: number) {
  return prisma.lowConfidenceQuestion.findMany({
    where: { matchedReviewId: null },
    orderBy: { id: "asc" },
    take: limit,
  });
}

export async function listReviewCandidates(
  limit = 200,
): Promise<{ id: number; normalized_question: string }[]> {
  const rows = await prisma.reviewQueue.findMany({
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: { id: true, normalizedQuestion: true },
  });
  return rows.map((r) => ({
    id: r.id,
    normalized_question: r.normalizedQuestion,
  }));
}

export interface MatchLowConfidenceResult {
  reviewId: number;
  created: boolean;
}

export async function matchLowConfidence(
  lowConfidenceId: number,
  normalizedQuestion: string,
  aiSuggestedAnswer: string | null,
  matchedReviewId: number | null,
): Promise<MatchLowConfidenceResult | null> {
  return prisma.$transaction(async (tx) => {
    if (matchedReviewId !== null) {
      const claimed = await tx.lowConfidenceQuestion.updateMany({
        where: { id: lowConfidenceId, matchedReviewId: null },
        data: { matchedReviewId },
      });
      if (claimed.count === 0) {
        return null;
      }
      await tx.reviewQueue.update({
        where: { id: matchedReviewId },
        data: { occurrenceCount: { increment: 1 } },
      });
      return { reviewId: matchedReviewId, created: false };
    }

    const current = await tx.lowConfidenceQuestion.findUnique({
      where: { id: lowConfidenceId },
      select: { matchedReviewId: true },
    });
    if (current?.matchedReviewId !== null) {
      return null;
    }
    const review = await tx.reviewQueue.create({
      data: { normalizedQuestion, aiSuggestedAnswer },
    });
    const claimed = await tx.lowConfidenceQuestion.updateMany({
      where: { id: lowConfidenceId, matchedReviewId: null },
      data: { matchedReviewId: review.id },
    });
    if (claimed.count === 0) {
      throw new Error("low-confidence question was claimed concurrently");
    }
    return { reviewId: review.id, created: true };
  });
}

export async function listReviewQueue(status: string | null) {
  return prisma.reviewQueue.findMany({
    where: status ? { reviewStatus: status } : {},
    orderBy: [{ occurrenceCount: "desc" }, { id: "desc" }],
  });
}

export async function getReviewDetail(reviewId: number) {
  const item = await prisma.reviewQueue.findUnique({ where: { id: reviewId } });
  if (!item) {
    return null;
  }
  const raws = await prisma.lowConfidenceQuestion.findMany({
    where: { matchedReviewId: reviewId },
    orderBy: { id: "asc" },
  });
  return { item, raws };
}

export async function updateReviewStatus(
  reviewId: number,
  status: string,
  approvedAnswer: string | null = null,
  tx: Transaction = prisma,
): Promise<boolean> {
  const result = await tx.reviewQueue.updateMany({
    where: { id: reviewId, reviewStatus: "pending_review" },
    data: {
      reviewStatus: status,
      ...(approvedAnswer !== null ? { approvedAnswer } : {}),
    },
  });
  return result.count === 1;
}

export async function decideStaging(
  ids: number[],
  status: "approved" | "rejected",
  tx: Transaction,
): Promise<boolean> {
  const result = await tx.qaExtractionStaging.updateMany({
    where: { id: { in: ids }, status: "kept" },
    data: { status },
  });
  return result.count === ids.length;
}

export async function deleteKnowledgeChunks(ids: number[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  await prisma.knowledgeChunk.deleteMany({ where: { id: { in: ids } } });
}

export interface EvalRunRow {
  id: number;
  triggeredBy: string;
  datasetSize: number;
  metrics: Record<string, number>;
  createdAt: Date;
}

export async function insertEvalRun(
  triggeredBy: string,
  datasetSize: number,
  metrics: Record<string, number>,
): Promise<number> {
  const row = await prisma.evalRun.create({
    data: { triggeredBy, datasetSize, metrics: toJson(metrics) ?? "" },
  });
  return row.id;
}

export async function listEvalRuns(limit = 10): Promise<EvalRunRow[]> {
  const rows = await prisma.evalRun.findMany({
    orderBy: { id: "desc" },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id,
    triggeredBy: r.triggeredBy,
    datasetSize: r.datasetSize,
    metrics: parseWith(metricRecordSchema, r.metrics) ?? {},
    createdAt: r.createdAt,
  }));
}

export interface ToolAuditInput {
  conversationId: number | null;
  toolCallId: string | null;
  toolName: string;
  toolSource: string;
  mcpServer: string | null;
  arguments: unknown;
  resultSummary: string | null;
  status: string;
  errorMessage: string | null;
  retryCount: number;
  durationMs: number | null;
}

export async function insertToolAudit(input: ToolAuditInput): Promise<void> {
  await prisma.toolAuditLog.create({
    data: {
      conversationId: input.conversationId,
      toolCallId: input.toolCallId,
      toolName: input.toolName,
      toolSource: input.toolSource,
      mcpServer: input.mcpServer,
      arguments: toJson(input.arguments),
      resultSummary: input.resultSummary,
      status: input.status,
      errorMessage: input.errorMessage,
      retryCount: input.retryCount,
      durationMs: input.durationMs,
    },
  });
}

export interface UpsertFaithCaseOptions {
  citations?: unknown;
  strategy?: string;
  judgeModel?: string | null;
}

export async function upsertFaithCase(
  evalId: string,
  bucket: string,
  query: string,
  answer: string,
  reason: string,
  options: UpsertFaithCaseOptions = {},
): Promise<[number, boolean]> {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(42, hashtext(${evalId}))`;
    const row = await tx.faithCase.findUnique({ where: { evalId } });
    if (!row) {
      const created = await tx.faithCase.create({
        data: {
          evalId,
          bucket,
          query,
          answer,
          reason,
          citations: toJson(options.citations ?? null),
          strategy: options.strategy ?? "hybrid_rerank",
          judgeModel: options.judgeModel ?? null,
          status: "unresolved",
          seenCount: 1,
          firstSeenAt: now,
          lastSeenAt: now,
        },
      });
      return [created.id, false];
    }
    const reopened = row.status !== "unresolved";
    await tx.faithCase.update({
      where: { id: row.id },
      data: {
        bucket,
        query,
        answer,
        reason,
        strategy: options.strategy ?? "hybrid_rerank",
        judgeModel: options.judgeModel ?? null,
        ...(options.citations !== undefined
          ? { citations: toJson(options.citations) }
          : {}),
        seenCount: { increment: 1 },
        lastSeenAt: now,
        status: "unresolved",
      },
    });
    return [row.id, reopened];
  });
}

export interface FaithCounts {
  unresolved: number;
  resolved: number;
  dismissed: number;
}

export async function listFaithCases(
  status: string | null = null,
  page = 1,
  size = 5,
) {
  const counts: FaithCounts = { unresolved: 0, resolved: 0, dismissed: 0 };
  const grouped = await prisma.faithCase.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  for (const g of grouped) {
    if (
      g.status === "unresolved" ||
      g.status === "resolved" ||
      g.status === "dismissed"
    ) {
      counts[g.status] = g._count._all;
    }
  }
  const total = status
    ? await prisma.faithCase.count({ where: { status } })
    : counts.unresolved + counts.resolved + counts.dismissed;
  const offset = Math.max(0, (page - 1) * size);
  const orderBy = [{ lastSeenAt: "desc" as const }, { id: "desc" as const }];
  if (status) {
    const rows = await prisma.faithCase.findMany({
      where: { status },
      orderBy,
      skip: offset,
      take: size,
    });
    return { rows, total, counts };
  }

  const unresolvedTake = Math.max(
    0,
    Math.min(size, counts.unresolved - offset),
  );
  const unresolved =
    unresolvedTake > 0
      ? await prisma.faithCase.findMany({
          where: { status: "unresolved" },
          orderBy,
          skip: offset,
          take: unresolvedTake,
        })
      : [];
  const remaining = size - unresolved.length;
  const resolvedOffset = Math.max(0, offset - counts.unresolved);
  const handled =
    remaining > 0
      ? await prisma.faithCase.findMany({
          where: { status: { not: "unresolved" } },
          orderBy,
          skip: resolvedOffset,
          take: remaining,
        })
      : [];
  return { rows: [...unresolved, ...handled], total, counts };
}

export async function faithCaseStatusMap(): Promise<Record<string, string>> {
  const rows = await prisma.faithCase.findMany({
    select: { evalId: true, status: true },
  });
  return Object.fromEntries(rows.map((r) => [r.evalId, r.status]));
}

export async function setFaithCaseStatus(
  caseId: number,
  status: string,
  resolution: string | null = null,
) {
  const row = await prisma.faithCase.findUnique({ where: { id: caseId } });
  if (!row) {
    return null;
  }
  return prisma.faithCase.update({
    where: { id: caseId },
    data:
      status === "unresolved"
        ? { status, resolvedAt: null, resolution: null }
        : { status, resolvedAt: new Date(), resolution },
  });
}

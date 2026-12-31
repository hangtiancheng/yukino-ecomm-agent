import type { Chunk } from "./documents.ts";
import * as milvus from "./milvus.ts";

import { settings } from "#/config.ts";
import { embedTexts } from "#/core/embeddings.ts";
import {
  deleteKnowledgeChunks,
  insertKnowledgeChunks,
  listChunksForVectorization,
  markChunkVectorized,
  markChunkVectorizedExternal,
  rependChunkTexts,
  type Transaction,
  type RependChunkInput,
} from "#/db/repository.ts";

export async function writePending(
  chunks: Chunk[],
  tx?: Transaction,
): Promise<number[]> {
  return insertKnowledgeChunks(chunks, tx);
}

export async function deleteChunks(ids: number[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  if (milvus.milvusEnabled()) {
    await milvus.deleteRows(ids);
  }
  await deleteKnowledgeChunks(ids);
}

export type RependChunk = RependChunkInput;

export async function rependChunks(chunks: RependChunk[]): Promise<void> {
  if (chunks.length === 0) {
    return;
  }
  if (milvus.milvusEnabled()) {
    await milvus.deleteRows(chunks.map((chunk) => chunk.id));
  }
  await rependChunkTexts(chunks);
}

function* batches<T>(items: T[], size: number): Generator<T[]> {
  for (let i = 0; i < items.length; i += size) {
    yield items.slice(i, i + size);
  }
}

const MAX_EMBED_BATCH = 20;

async function embedInChunks(texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  for (const chunk of batches(texts, MAX_EMBED_BATCH)) {
    vectors.push(...(await embedTexts(chunk)));
  }
  return vectors;
}

export async function vectorizePending(
  batchSize = 64,
  ids?: number[],
  tx?: Transaction,
): Promise<number> {
  if (!Number.isSafeInteger(batchSize) || batchSize <= 0) {
    throw new RangeError("Invalid vectorization batch size");
  }
  const useMilvus = milvus.milvusEnabled();
  const pending = ids
    ? await listChunksForVectorization(useMilvus, settings.embedModel, ids, tx)
    : await listChunksForVectorization(useMilvus, settings.embedModel);
  const externalRows: typeof pending = [];
  let done = 0;
  for (const batch of batches(pending, batchSize)) {
    const texts = batch.map(
      (row) => `${row.category}\n${row.questions}\n${row.answer}`,
    );
    const vectors = await embedInChunks(texts);
    if (useMilvus) {
      const rows = batch.map((row, index): milvus.MilvusRow => ({
        id: row.id,
        dense: vectors[index],
        text: texts[index],
        question: row.questions,
        answer: row.answer,
        section_path: row.sectionPath ?? "",
        content_type: row.contentType ?? "",
        category: row.category ?? "",
      }));
      await milvus.upsert(rows);
      externalRows.push(...batch);
    } else {
      for (let index = 0; index < batch.length; index += 1) {
        const row = batch[index];
        await markChunkVectorized(
          row.id,
          String(row.id),
          vectors[index],
          settings.embedModel,
          tx,
          row,
        );
        done += 1;
      }
    }
  }
  if (externalRows.length > 0) {
    await milvus.flush();
    for (const row of externalRows) {
      await markChunkVectorizedExternal(
        row.id,
        String(row.id),
        settings.embedModel,
        tx,
        row,
      );
      done += 1;
    }
  }
  return done;
}

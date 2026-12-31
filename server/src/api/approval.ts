import { HTTPException } from "hono/http-exception";

import { prisma } from "#/db/client.ts";
import type { Transaction } from "#/db/repository.ts";
import type { Chunk } from "#/kb/documents.ts";
import * as dualwrite from "#/kb/dualwrite.ts";
import { childLogger } from "#/logger.ts";

const log = childLogger("api.approval");

// Claim the entire selection first. Other readers cannot see provisional chunks,
// and PostgreSQL releases the claim on rollback or connection loss.
export async function decide(
  claim: (tx: Transaction) => Promise<boolean>,
  chunks: Chunk[] = [],
): Promise<number[]> {
  let ids: number[] = [];
  try {
    return await prisma.$transaction(
      async (tx) => {
        if (!(await claim(tx))) {
          throw new HTTPException(409, {
            message:
              "The selection is no longer pending review. Refresh and retry.",
          });
        }
        if (chunks.length) {
          ids = await dualwrite.writePending(chunks, tx);
          await dualwrite.vectorizePending(64, ids, tx);
        }
        return ids;
      },
      { timeout: 120_000 },
    );
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    log.error({ err: error, ids }, "Review transaction failed");
    if (ids.length) {
      // A connection failure during commit can leave the outcome unknown.
      try {
        const persisted = await prisma.knowledgeChunk.count({
          where: { id: { in: ids } },
        });
        if (persisted === 0) {
          await dualwrite.deleteChunks(ids);
        }
      } catch (cleanupError) {
        log.error(
          { err: cleanupError, ids },
          "Check external vectors after rollback",
        );
      }
    }
    throw new HTTPException(502, {
      message:
        "Review failed. Check database and embedding services, then refresh the queue before retrying.",
    });
  }
}

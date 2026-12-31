import { closeDb, prisma } from "#/db/client.ts";
import * as repository from "#/db/repository.ts";
import * as documents from "#/kb/documents.ts";
import * as milvus from "#/kb/milvus.ts";

try {
  const count = await prisma.$transaction(
    async (tx) => {
      // Exclude concurrent decisions while taking the snapshot and rebuilding it.
      await tx.$executeRaw`LOCK TABLE "ReviewQueue", "QaExtractionStaging", "KnowledgeChunk" IN SHARE ROW EXCLUSIVE MODE`;
      const approvedReviews = await tx.reviewQueue.findMany({
        where: { reviewStatus: "approved" },
      });
      const approvedStaging = await tx.qaExtractionStaging.findMany({
        where: { status: "approved" },
      });
      const preserved = [
        ...approvedReviews.flatMap((item) =>
          item.approvedAnswer
            ? [
                documents.approvedReviewChunk(
                  item.normalizedQuestion,
                  item.approvedAnswer,
                ),
              ]
            : [],
        ),
        ...approvedStaging.map((item) =>
          documents.approvedStagingChunk(item.question, item.answer),
        ),
      ];

      await tx.knowledgeChunk.deleteMany();
      await tx.qaExtractionStaging.deleteMany({
        where: { status: { not: "approved" } },
      });
      await repository.insertKnowledgeChunks(preserved, tx);
      if (milvus.milvusEnabled()) {
        await milvus.drop();
      }
      return preserved.length;
    },
    { timeout: 120_000 },
  );
  console.log(
    `✅ KB reset; preserved ${count} approved answers as pending chunks. Re-run: kb-build && kb-vectorize`,
  );
} finally {
  await Promise.all([closeDb(), milvus.close()]);
}

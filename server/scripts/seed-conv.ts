import { closeDb, prisma } from "#/db/client.ts";

const examples = [
  [
    "seed-u1",
    "How long does dispatch usually take?",
    "In-stock items are dispatched within 48 hours of payment; pre-order items follow the dispatch time indicated on the product detail page.",
  ],
  [
    "seed-u2",
    "How much do I need to spend for free shipping?",
    "Orders of 99 yuan or more ship free; below that, a 10-yuan shipping fee is charged; shipping to remote areas is calculated separately.",
  ],
] as const;
try {
  const inserted = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(904101)`;
    let count = 0;
    for (const [userId, question, answer] of examples) {
      if (await tx.conversation.findFirst({ where: { userId } })) {
        continue;
      }
      const conversation = await tx.conversation.create({
        data: { userId, status: "closed" },
      });
      await tx.message.createMany({
        data: [
          { conversationId: conversation.id, role: "user", content: question },
          {
            conversationId: conversation.id,
            role: "assistant",
            content: answer,
          },
        ],
      });
      count++;
    }
    return count;
  });
  console.log("New historical conversations:", inserted);
} finally {
  await closeDb();
}

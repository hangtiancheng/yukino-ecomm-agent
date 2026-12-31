import { expect, it } from "vitest";

import { orderedVectors } from "#/core/embeddings.ts";
it("binds vectors by input index and rejects partial or corrupt responses", () => {
  const a = { index: 0, embedding: [1, 0] };
  const b = { index: 1, embedding: [0, 1] };
  expect(orderedVectors([b, a], 2)).toEqual([a.embedding, b.embedding]);
  for (const rows of [
    [a],
    [a, a],
    [a, { ...b, embedding: [1] }],
    [a, { ...b, embedding: [1, NaN] }],
  ]) {
    expect(() => orderedVectors(rows, 2)).toThrow();
  }
});

import OpenAI from "openai";

import { embeddingsEnabled, settings } from "#/config.ts";

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (client === null) {
    client = new OpenAI({
      baseURL: settings.embedBaseUrl,
      apiKey: settings.embedApiKey,
      timeout: 30_000,
      maxRetries: 1,
    });
  }
  return client;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!texts.length) {
    return [];
  }
  if (!embeddingsEnabled()) {
    throw new Error(
      "EMBED_API_KEY is not configured; embedding-backed jobs (kb-vectorize and approval) are unavailable",
    );
  }
  const resp = await getClient().embeddings.create({
    model: settings.embedModel,
    input: texts,
  });
  return orderedVectors(resp.data, texts.length);
}

export function orderedVectors(
  data: { index: number; embedding: number[] }[],
  expected: number,
): number[][] {
  const ordered = data.toSorted((a, b) => a.index - b.index);
  const dim = ordered[0]?.embedding?.length;
  if (
    !dim ||
    ordered.length !== expected ||
    ordered.some(
      (item, index) =>
        item.index !== index ||
        !Array.isArray(item.embedding) ||
        item.embedding.length !== dim ||
        !item.embedding.every(Number.isFinite),
    )
  ) {
    throw new Error(
      "Invalid embedding response: expected one finite vector of equal dimension per input index",
    );
  }
  return ordered.map((item) => item.embedding);
}

export async function embedQuery(text: string): Promise<number[]> {
  return (await embedTexts([text]))[0];
}

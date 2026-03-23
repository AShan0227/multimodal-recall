import { describe, expect, it } from "vitest";
import { LateFusionRanker, termSimilarity, tokenize } from "../src/ranker.js";

describe("LateFusionRanker", () => {
  const ranker = new LateFusionRanker();

  it("scores exact term matches highest", () => {
    expect(termSimilarity("retry", "retry")).toBe(1);
  });

  it("scores prefix matches", () => {
    expect(termSimilarity("retry", "retries")).toBe(0.7);
  });

  it("scores substring matches", () => {
    expect(termSimilarity("time", "timeout")).toBe(0.3);
  });

  it("returns zero for unrelated terms", () => {
    expect(termSimilarity("retry", "latency")).toBe(0);
  });

  it("tokenizes mixed content", () => {
    expect(tokenize("retry(fn, maxRetries)")).toContain("maxretries");
  });

  it("produces higher scores for more relevant chunks", () => {
    const high = ranker.score("database timeout retry", "retry database timeout handler");
    const low = ranker.score("database timeout retry", "frontend animation styles");
    expect(high).toBeGreaterThan(low);
  });

  it("reranks candidates by late fusion score", () => {
    const reranked = ranker.rerank("retry logic", [
      {
        chunkId: 1,
        memoryId: 1,
        modality: "code",
        chunkContent: "retry logic helper",
        bm25Score: 1,
        createdAt: new Date().toISOString(),
        weight: 1
      },
      {
        chunkId: 2,
        memoryId: 2,
        modality: "text",
        chunkContent: "calendar reminder",
        bm25Score: 10,
        createdAt: new Date().toISOString(),
        weight: 1
      }
    ]);

    expect(reranked[0]?.memoryId).toBe(1);
  });
});

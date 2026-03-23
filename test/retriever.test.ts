import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ContentChunker } from "../src/chunker.js";
import { ContentEncoder } from "../src/encoder.js";
import { MultimodalIndexer } from "../src/indexer.js";
import { LateFusionRanker } from "../src/ranker.js";
import { HierarchicalRetriever } from "../src/retriever.js";
import { MemorySchema } from "../src/schema.js";
import { MultimodalStore } from "../src/store.js";
import { cleanupDb, testDbPath } from "./helpers.js";

describe("HierarchicalRetriever", () => {
  let path: string;
  let store: MultimodalStore;
  let indexer: MultimodalIndexer;
  let retriever: HierarchicalRetriever;

  beforeEach(async () => {
    path = testDbPath("retriever");
    store = new MultimodalStore(path);
    indexer = new MultimodalIndexer(store, new ContentEncoder(), new ContentChunker(), new MemorySchema());
    retriever = new HierarchicalRetriever(store, new LateFusionRanker());

    await indexer.index({
      content: "Database timeout during deployment runbook",
      modality: "text",
      domain: "engineering",
      createdAt: new Date(Date.now() - 10_000).toISOString()
    });
    await indexer.index({
      content: "function retryDatabaseCall() { return withRetry(timeoutMs); }",
      modality: "code",
      domain: "engineering",
      createdAt: new Date().toISOString()
    });
    await indexer.index({
      content: "Architecture diagram with five microservices and shared database",
      modality: "image",
      domain: "engineering"
    });
  });

  afterEach(() => {
    store.close();
    cleanupDb(path);
  });

  it("retrieves relevant memories", async () => {
    const results = await retriever.retrieve({ query: "database timeout", limit: 2 });
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.content.toLowerCase()).toContain("database");
  });

  it("hydrates chunk details at L2", async () => {
    const results = await retriever.retrieve({ query: "deployment runbook", limit: 1 });
    expect(results[0]?.chunks.length).toBeGreaterThan(0);
  });

  it("filters retrieval by modality", async () => {
    const results = await retriever.retrieve({
      query: "database",
      modalities: ["code"],
      limit: 5
    });
    expect(results.every((result) => result.modality === "code")).toBe(true);
  });

  it("filters retrieval by domain", async () => {
    const results = await retriever.retrieve({
      query: "database",
      domain: "engineering",
      limit: 5
    });
    expect(results.length).toBeGreaterThan(0);
  });

  it("increments access count when retrieving", async () => {
    const [result] = await retriever.retrieve({ query: "deployment", limit: 1 });
    const memory = await store.getMemory(result.id);
    expect(memory?.accessCount).toBe(1);
  });

  it("prefers recent results when relevance is close", async () => {
    const results = await retriever.retrieve({ query: "database", limit: 2 });
    expect(results[0]?.modality).toBe("code");
  });

  it("returns cross-modal matches with source context", async () => {
    const results = await retriever.crossModal({
      query: "retry database",
      sourceModality: "code",
      targetModality: "text",
      limit: 2
    });
    expect(results[0]?.modality).toBe("text");
    expect(results[0]?.sourceContext.length).toBeGreaterThan(0);
  });
});

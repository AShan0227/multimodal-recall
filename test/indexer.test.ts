import { afterEach, describe, expect, it } from "vitest";
import { ContentChunker } from "../src/chunker.js";
import { ContentEncoder } from "../src/encoder.js";
import { MultimodalIndexer } from "../src/indexer.js";
import { MemorySchema } from "../src/schema.js";
import { MultimodalStore } from "../src/store.js";
import { cleanupDb, testDbPath } from "./helpers.js";

describe("MultimodalIndexer", () => {
  const paths: string[] = [];

  afterEach(() => {
    while (paths.length > 0) {
      cleanupDb(paths.pop() as string);
    }
  });

  it("indexes a text memory into the store", async () => {
    const path = testDbPath("indexer-text");
    paths.push(path);
    const store = new MultimodalStore(path);
    const indexer = new MultimodalIndexer(store, new ContentEncoder(), new ContentChunker(), new MemorySchema());
    const id = await indexer.index({ content: "database timeout issue", modality: "text" });
    expect(await store.getMemory(id)).not.toBeNull();
    store.close();
  });

  it("merges encoder metadata into stored metadata", async () => {
    const path = testDbPath("indexer-metadata");
    paths.push(path);
    const store = new MultimodalStore(path);
    const indexer = new MultimodalIndexer(store);
    const id = await indexer.index({ content: "function retryFetch() {}", modality: "code" });
    const memory = await store.getMemory(id);
    expect(memory?.metadata.identifiers).toBeDefined();
    store.close();
  });

  it("validates structured content against a schema", async () => {
    const path = testDbPath("indexer-schema");
    paths.push(path);
    const store = new MultimodalStore(path);
    const schema = new MemorySchema();
    schema.defineSchema("metric", { required: ["metric", "value"] });
    const indexer = new MultimodalIndexer(store, new ContentEncoder(), new ContentChunker(), schema);
    const id = await indexer.index({
      content: JSON.stringify({ metric: "latency", value: 100 }),
      modality: "structured",
      schema: "metric"
    });
    expect(id).toBe(1);
    store.close();
  });

  it("throws when structured content is missing schema fields", async () => {
    const path = testDbPath("indexer-schema-fail");
    paths.push(path);
    const store = new MultimodalStore(path);
    const schema = new MemorySchema();
    schema.defineSchema("metric", { required: ["metric", "value"] });
    const indexer = new MultimodalIndexer(store, new ContentEncoder(), new ContentChunker(), schema);
    await expect(
      indexer.index({
        content: JSON.stringify({ metric: "latency" }),
        modality: "structured",
        schema: "metric"
      })
    ).rejects.toThrow("Structured content missing required fields");
    store.close();
  });

  it("returns access to the schema registry", () => {
    const path = testDbPath("indexer-registry");
    paths.push(path);
    const store = new MultimodalStore(path);
    const schema = new MemorySchema();
    const indexer = new MultimodalIndexer(store, new ContentEncoder(), new ContentChunker(), schema);
    expect(indexer.getSchemaRegistry()).toBe(schema);
    store.close();
  });
});

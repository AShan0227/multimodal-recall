import { afterEach, describe, expect, it } from "vitest";
import { MultimodalStore } from "../src/store.js";
import { cleanupDb, testDbPath } from "./helpers.js";

describe("MultimodalStore", () => {
  const paths: string[] = [];

  afterEach(() => {
    while (paths.length > 0) {
      cleanupDb(paths.pop() as string);
    }
  });

  it("stores and retrieves a memory", async () => {
    const path = testDbPath("store-basic");
    paths.push(path);
    const store = new MultimodalStore(path);
    const id = await store.storeMemory(
      { content: "deployment timeout", modality: "text", tags: ["deploy"] },
      ["deployment timeout"]
    );
    const memory = await store.getMemory(id);
    expect(memory?.content).toBe("deployment timeout");
    store.close();
  });

  it("stores chunks for a memory", async () => {
    const path = testDbPath("store-chunks");
    paths.push(path);
    const store = new MultimodalStore(path);
    const id = await store.storeMemory(
      { content: "a\n\nb", modality: "text" },
      ["a", "b"]
    );
    const chunks = await store.getMemoryChunks(id);
    expect(chunks).toHaveLength(2);
    store.close();
  });

  it("searches FTS chunks", async () => {
    const path = testDbPath("store-search");
    paths.push(path);
    const store = new MultimodalStore(path);
    await store.storeMemory(
      { content: "database timeout issue", modality: "text", domain: "engineering" },
      ["database timeout issue"]
    );
    const results = await store.searchChunks("database timeout");
    expect(results[0]?.chunkContent).toContain("database timeout");
    store.close();
  });

  it("filters chunk searches by modality", async () => {
    const path = testDbPath("store-modality");
    paths.push(path);
    const store = new MultimodalStore(path);
    await store.storeMemory({ content: "retry helper", modality: "code" }, ["retry helper"]);
    await store.storeMemory({ content: "retry note", modality: "text" }, ["retry note"]);
    const results = await store.searchChunks("retry", { modalities: ["code"] });
    expect(results.every((entry) => entry.modality === "code")).toBe(true);
    store.close();
  });

  it("filters chunk searches by domain", async () => {
    const path = testDbPath("store-domain");
    paths.push(path);
    const store = new MultimodalStore(path);
    await store.storeMemory({ content: "latency metric", modality: "structured", domain: "monitoring" }, ["latency metric"]);
    await store.storeMemory({ content: "latency note", modality: "text", domain: "engineering" }, ["latency note"]);
    const results = await store.searchChunks("latency", { domain: "monitoring" });
    expect(results).toHaveLength(1);
    expect(results[0]?.memoryId).toBe(1);
    store.close();
  });

  it("increments access count", async () => {
    const path = testDbPath("store-access");
    paths.push(path);
    const store = new MultimodalStore(path);
    const id = await store.storeMemory({ content: "retry", modality: "text" }, ["retry"]);
    await store.incrementAccess(id);
    const memory = await store.getMemory(id);
    expect(memory?.accessCount).toBe(1);
    store.close();
  });
});

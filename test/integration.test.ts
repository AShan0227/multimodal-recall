import { afterEach, describe, expect, it } from "vitest";
import { MultimodalRecall } from "../src/index.js";
import { cleanupDb, testDbPath } from "./helpers.js";

describe("MultimodalRecall integration", () => {
  const paths: string[] = [];

  afterEach(() => {
    while (paths.length > 0) {
      cleanupDb(paths.pop() as string);
    }
  });

  it("stores and retrieves across modalities", async () => {
    const path = testDbPath("integration-basic");
    paths.push(path);
    const recall = new MultimodalRecall({ dbPath: path });

    await recall.store({
      content: "The deployment failed due to a database migration timeout",
      modality: "text",
      domain: "engineering",
      tags: ["deployment", "failure", "database"]
    });

    await recall.store({
      content: "function retry(fn, max=3) { for(let i=0; i<max; i++) try { return fn() } catch(e) { if(i===max-1) throw e } }",
      modality: "code",
      language: "typescript",
      domain: "engineering",
      tags: ["retry", "error-handling"]
    });

    const results = await recall.retrieve({
      query: "database timeout retry",
      modalities: ["text", "code"],
      limit: 5
    });

    expect(results.map((entry) => entry.modality)).toContain("text");
    expect(results.map((entry) => entry.modality)).toContain("code");
    recall.close();
  });

  it("supports custom structured schemas", async () => {
    const path = testDbPath("integration-schema");
    paths.push(path);
    const recall = new MultimodalRecall({ dbPath: path });
    recall.defineSchema("performance-metric", {
      required: ["metric", "value", "unit"],
      optional: ["threshold"]
    });

    await recall.store({
      content: JSON.stringify({ metric: "latency", value: 250, unit: "ms", threshold: 200 }),
      modality: "structured",
      schema: "performance-metric",
      domain: "monitoring"
    });

    const results = await recall.retrieve({ query: "latency threshold", limit: 1 });
    expect(results[0]?.schemaName).toBe("performance-metric");
    recall.close();
  });

  it("returns cross-modal retrieval results", async () => {
    const path = testDbPath("integration-cross-modal");
    paths.push(path);
    const recall = new MultimodalRecall({ dbPath: path });

    await recall.store({
      content: "function retryDatabaseCall() { return retry(operation); }",
      modality: "code",
      domain: "engineering"
    });
    await recall.store({
      content: "Use retry logic when the database connection times out.",
      modality: "text",
      domain: "engineering"
    });

    const results = await recall.crossModal({
      query: "retry logic",
      sourceModality: "code",
      targetModality: "text",
      limit: 3
    });

    expect(results[0]?.content).toContain("retry logic");
    recall.close();
  });

  it("lists defined schemas", async () => {
    const path = testDbPath("integration-list-schemas");
    paths.push(path);
    const recall = new MultimodalRecall({ dbPath: path });
    recall.defineSchema("bug-report", {
      required: ["title", "severity", "steps"],
      optional: ["expected", "actual", "screenshot"]
    });
    expect(Object.keys(recall.listSchemas())).toContain("bug-report");
    recall.close();
  });
});

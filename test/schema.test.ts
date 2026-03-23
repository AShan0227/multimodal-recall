import { describe, expect, it } from "vitest";
import { MemorySchema } from "../src/schema.js";

describe("MemorySchema", () => {
  it("registers and lists schemas", () => {
    const schema = new MemorySchema();
    schema.defineSchema("bug-report", { required: ["title"], optional: ["severity"] });
    expect(schema.listSchemas()["bug-report"]).toEqual({
      required: ["title"],
      optional: ["severity"]
    });
  });

  it("validates matching structured content", () => {
    const schema = new MemorySchema();
    schema.defineSchema("metric", { required: ["metric", "value"] });
    const result = schema.validate(JSON.stringify({ metric: "latency", value: 250 }), "metric");
    expect(result.valid).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it("detects missing required fields", () => {
    const schema = new MemorySchema();
    schema.defineSchema("metric", { required: ["metric", "value"] });
    const result = schema.validate(JSON.stringify({ metric: "latency" }), "metric");
    expect(result.valid).toBe(false);
    expect(result.missing).toEqual(["value"]);
  });

  it("reports unexpected fields", () => {
    const schema = new MemorySchema();
    schema.defineSchema("metric", { required: ["metric"] });
    const result = schema.validate(JSON.stringify({ metric: "latency", extra: true }), "metric");
    expect(result.unexpected).toEqual(["extra"]);
  });

  it("throws for unknown schemas", () => {
    const schema = new MemorySchema();
    expect(() => schema.validate("{}", "missing")).toThrow("Unknown schema");
  });

  it("throws when defining an empty schema name", () => {
    const schema = new MemorySchema();
    expect(() => schema.defineSchema("   ", { required: ["field"] })).toThrow("Schema name is required");
  });
});

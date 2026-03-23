import { describe, expect, it } from "vitest";
import { ContentEncoder } from "../src/encoder.js";

describe("ContentEncoder", () => {
  const encoder = new ContentEncoder();

  it("normalizes text whitespace", () => {
    const result = encoder.encode({ content: "hello   world\n\nagain", modality: "text" });
    expect(result.searchableText).toBe("hello world again");
  });

  it("extracts identifiers from code", () => {
    const result = encoder.encode({
      content: "function retryFetch(maxRetries) { return maxRetries; }",
      modality: "code"
    });
    expect(result.searchableText).toContain("retryfetch");
    expect(result.searchableText).toContain("max");
  });

  it("extracts comments from code", () => {
    const result = encoder.encode({
      content: "// handles timeout\nfunction retry() {}",
      modality: "code"
    });
    expect(result.searchableText).toContain("handles timeout");
  });

  it("extracts function signatures from code", () => {
    const result = encoder.encode({
      content: "async function fetchUser(id, opts) { return { id, opts }; }",
      modality: "code"
    });
    expect(result.metadata.signatures).toContain("fetchUser(id, opts)");
  });

  it("flattens structured content", () => {
    const result = encoder.encode({
      content: JSON.stringify({ metric: "latency", nested: { threshold: 200 } }),
      modality: "structured"
    });
    expect(result.searchableText).toContain("metric: latency");
    expect(result.searchableText).toContain("nested.threshold: 200");
  });

  it("includes image path metadata in image encoding", () => {
    const result = encoder.encode({
      content: "system architecture diagram",
      modality: "image",
      imagePath: "/tmp/diagram.png"
    });
    expect(result.searchableText).toContain("/tmp/diagram.png");
  });
});

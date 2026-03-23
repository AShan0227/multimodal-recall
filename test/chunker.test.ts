import { describe, expect, it } from "vitest";
import { ContentChunker } from "../src/chunker.js";

describe("ContentChunker", () => {
  const chunker = new ContentChunker();

  it("splits text by paragraphs", () => {
    const chunks = chunker.chunk({
      content: "first paragraph\n\nsecond paragraph",
      modality: "text"
    });
    expect(chunks).toHaveLength(2);
  });

  it("splits long text into bounded chunks", () => {
    const longText = "a".repeat(1100);
    const chunks = chunker.chunk({ content: longText, modality: "text" });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].length).toBeLessThanOrEqual(500);
  });

  it("adds overlap between text chunks", () => {
    const longText = `${"alpha ".repeat(120)}${"beta ".repeat(120)}`;
    const chunks = chunker.chunk({ content: longText, modality: "text" });
    expect(chunks[1]).toContain(chunks[0].slice(-20).trim().split(" ")[0]);
  });

  it("splits code into logical blocks", () => {
    const chunks = chunker.chunk({
      content: "function a() {}\nfunction b() {}",
      modality: "code"
    });
    expect(chunks).toHaveLength(2);
  });

  it("keeps a single chunk when code heuristics do not split", () => {
    const chunks = chunker.chunk({
      content: "return value + 1;",
      modality: "code"
    });
    expect(chunks).toEqual(["return value + 1;"]);
  });

  it("creates one chunk per top-level structured key", () => {
    const chunks = chunker.chunk({
      content: JSON.stringify({ metric: "latency", threshold: 200, unit: "ms" }),
      modality: "structured"
    });
    expect(chunks).toHaveLength(3);
  });

  it("uses a single chunk for image descriptions", () => {
    const chunks = chunker.chunk({
      content: "diagram showing service boundaries",
      modality: "image"
    });
    expect(chunks).toEqual(["diagram showing service boundaries"]);
  });
});

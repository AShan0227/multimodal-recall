import type { ChunkInput } from "./types.js";
import { normalizeWhitespace } from "./encoder.js";

function withTextOverlap(chunks: string[], overlap = 50): string[] {
  return chunks.map((chunk, index) => {
    if (index === 0) {
      return chunk;
    }

    const previous = chunks[index - 1];
    const prefix = previous.slice(Math.max(0, previous.length - overlap));
    return normalizeWhitespace(`${prefix} ${chunk}`);
  });
}

function splitText(content: string): string[] {
  const paragraphs = content
    .split(/\n\s*\n/g)
    .map((paragraph) => normalizeWhitespace(paragraph))
    .filter(Boolean);

  const chunks: string[] = [];
  for (const paragraph of paragraphs.length > 0 ? paragraphs : [normalizeWhitespace(content)]) {
    if (paragraph.length <= 500) {
      chunks.push(paragraph);
      continue;
    }

    let start = 0;
    while (start < paragraph.length) {
      const piece = paragraph.slice(start, start + 500).trim();
      if (piece) {
        chunks.push(piece);
      }
      start += 450;
    }
  }

  return withTextOverlap(chunks);
}

function splitCode(content: string): string[] {
  const normalized = content.replace(/\r/g, "");
  const blocks = normalized
    .split(/\n(?=(?:export\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+[A-Za-z_])/g)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.length > 0 ? blocks.map(normalizeWhitespace) : [normalizeWhitespace(content)];
}

function splitStructured(content: string): string[] {
  const parsed = JSON.parse(content) as Record<string, unknown>;
  return Object.entries(parsed).map(([key, value]) =>
    normalizeWhitespace(`${key}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
  );
}

export class ContentChunker {
  chunk(input: ChunkInput): string[] {
    switch (input.modality) {
      case "text":
        return splitText(input.content);
      case "code":
        return splitCode(input.content);
      case "structured":
        return splitStructured(input.content);
      case "image":
        return [normalizeWhitespace(input.content)];
      default:
        return [normalizeWhitespace(input.content)];
    }
  }
}

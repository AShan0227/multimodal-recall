import type { EncodedContent, MemoryInput, Modality } from "./types.js";

const whitespace = /\s+/g;
const identifierPattern = /\b[A-Za-z_][A-Za-z0-9_]*\b/g;
const signaturePattern =
  /\b(?:async\s+)?(?:function\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/g;
const commentPattern = /(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)/g;

function normalizeWhitespace(value: string): string {
  return value.replace(whitespace, " ").trim();
}

function splitIdentifier(identifier: string): string[] {
  return identifier
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .map((part) => part.toLowerCase())
    .filter(Boolean);
}

function flattenStructuredValue(value: unknown, prefix = ""): string[] {
  if (value === null || value === undefined) {
    return prefix ? [`${prefix}: null`] : ["null"];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      flattenStructuredValue(item, prefix ? `${prefix}[${index}]` : `[${index}]`)
    );
  }

  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, nested]) =>
      flattenStructuredValue(nested, prefix ? `${prefix}.${key}` : key)
    );
  }

  return [prefix ? `${prefix}: ${String(value)}` : String(value)];
}

function tryParseJson(content: string): unknown | null {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return null;
  }
}

function encodeText(content: string): EncodedContent {
  return {
    searchableText: normalizeWhitespace(content),
    metadata: {}
  };
}

function encodeCode(content: string): EncodedContent {
  const comments = [...content.matchAll(commentPattern)].map((match) =>
    normalizeWhitespace(match[0].replace(/^[/#*\s]+/gm, " "))
  );

  const identifiers = new Set<string>();
  for (const match of content.matchAll(identifierPattern)) {
    identifiers.add(match[0]);
    for (const fragment of splitIdentifier(match[0])) {
      identifiers.add(fragment);
    }
  }

  const signatures = [...content.matchAll(signaturePattern)].map((match) => {
    const fn = match[1];
    const params = normalizeWhitespace(match[2].replace(/\s*,\s*/g, ", "));
    return params ? `${fn}(${params})` : `${fn}()`;
  });

  const parts = [
    normalizeWhitespace(content),
    ...comments,
    ...signatures,
    ...[...identifiers].map((value) => value.toLowerCase())
  ].filter(Boolean);

  return {
    searchableText: normalizeWhitespace(parts.join(" ")),
    metadata: {
      identifiers: [...identifiers],
      signatures
    }
  };
}

function encodeStructured(content: string): EncodedContent {
  const parsed = tryParseJson(content);
  const flattened =
    parsed === null
      ? [normalizeWhitespace(content)]
      : flattenStructuredValue(parsed);
  const keys = flattened
    .map((entry) => entry.split(":")[0]?.trim())
    .filter((value): value is string => Boolean(value));

  return {
    searchableText: normalizeWhitespace(flattened.join(", ")),
    metadata: {
      keys
    }
  };
}

function encodeImage(content: string, metadata: Record<string, unknown>): EncodedContent {
  const parts = [content, metadata.imagePath].filter(Boolean).map(String);
  return {
    searchableText: normalizeWhitespace(parts.join(" ")),
    metadata
  };
}

export class ContentEncoder {
  encode(input: Pick<MemoryInput, "content" | "modality" | "imagePath" | "metadata">): EncodedContent {
    const metadata = { ...(input.metadata ?? {}) };

    switch (input.modality) {
      case "text":
        return encodeText(input.content);
      case "code":
        return encodeCode(input.content);
      case "structured":
        return encodeStructured(input.content);
      case "image":
        return encodeImage(input.content, { ...metadata, imagePath: input.imagePath ?? null });
      default:
        throw new Error(`Unsupported modality: ${String(input.modality as Modality)}`);
    }
  }
}

export { normalizeWhitespace };

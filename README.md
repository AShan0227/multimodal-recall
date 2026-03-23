# multimodal-recall

Multimodal agent memory for text, code, structured data, and image descriptions. It stores heterogeneous memories in SQLite, indexes them through FTS5, and retrieves them with a ColPali-inspired late-fusion reranker plus a three-level retrieval pipeline.

## Why multimodal memory?

Agent workflows rarely stay in one modality:

- A deployment issue may start as a text note, link to a code fix, and end with a dashboard metric.
- Architecture knowledge often lives in diagrams and prose together.
- Operational memory benefits from structured measurements, freeform notes, and snippets of code in the same retrieval surface.

`multimodal-recall` gives those artifacts one interface instead of forcing every memory into plain text documents.

## Install

```bash
npm install multimodal-recall
```

## Usage

```ts
import { MultimodalRecall } from "multimodal-recall";

const recall = new MultimodalRecall({ dbPath: "./recall.db" });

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

await recall.store({
  content: JSON.stringify({ metric: "latency", value: 250, unit: "ms", threshold: 200 }),
  modality: "structured",
  schema: "performance-metric",
  domain: "monitoring"
});

await recall.store({
  content: "Architecture diagram showing microservices layout with 5 services",
  modality: "image",
  imagePath: "/docs/architecture.png",
  domain: "engineering",
  tags: ["architecture", "diagram"]
});

const results = await recall.retrieve({
  query: "how to handle database timeout",
  modalities: ["text", "code"],
  limit: 5
});

const related = await recall.crossModal({
  query: "retry logic",
  sourceModality: "code",
  targetModality: "text"
});

recall.defineSchema("bug-report", {
  required: ["title", "severity", "steps"],
  optional: ["expected", "actual", "screenshot"]
});
```

## Retrieval Pipeline

```text
                query
                  |
                  v
      +------------------------+
      | L0 Fast Scan           |
      | FTS5 + BM25 top 50     |
      +------------------------+
                  |
                  v
      +------------------------+
      | L1 Rerank              |
      | late fusion + recency  |
      | + modality diversity   |
      +------------------------+
                  |
                  v
      +------------------------+
      | L2 Detail              |
      | hydrate full memories  |
      | and assembled chunks   |
      +------------------------+
```

## Modalities

- `text`: normalized text with paragraph-based chunking and overlap.
- `code`: identifiers, comments, and signatures are extracted into searchable chunks.
- `structured`: JSON is flattened into key-value retrieval text and validated with optional schemas.
- `image`: stores metadata and text descriptions only; no image bytes or vision model required.

## API

- `store(memory)`: encode, chunk, and persist a multimodal memory.
- `retrieve(query)`: hierarchical retrieval with optional modality and domain filters.
- `crossModal(query)`: retrieve related memories across source and target modalities.
- `defineSchema(name, definition)`: register a structured memory schema.
- `listSchemas()`: inspect registered schemas.

## Development

```bash
npm install
npm test
npm run build
```

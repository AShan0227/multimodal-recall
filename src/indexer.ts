import type { MemoryInput } from "./types.js";
import { ContentChunker } from "./chunker.js";
import { ContentEncoder } from "./encoder.js";
import { MemorySchema } from "./schema.js";
import { MultimodalStore } from "./store.js";

export class MultimodalIndexer {
  constructor(
    private readonly store: MultimodalStore,
    private readonly encoder = new ContentEncoder(),
    private readonly chunker = new ContentChunker(),
    private readonly schema = new MemorySchema()
  ) {}

  getSchemaRegistry(): MemorySchema {
    return this.schema;
  }

  async index(memory: MemoryInput): Promise<number> {
    if (memory.modality === "structured" && memory.schema) {
      const result = this.schema.validate(memory.content, memory.schema);
      if (!result.valid) {
        throw new Error(`Structured content missing required fields: ${result.missing.join(", ")}`);
      }
    }

    const encoded = this.encoder.encode(memory);
    const rawChunks = this.chunker.chunk({
      content: memory.content,
      modality: memory.modality,
      metadata: memory.metadata
    });
    const chunks = rawChunks.map((chunk) =>
      this.encoder.encode({
        content: chunk,
        modality: memory.modality,
        imagePath: memory.imagePath,
        metadata: memory.metadata
      }).searchableText
    );

    return this.store.storeMemory(
      {
        ...memory,
        metadata: {
          ...(memory.metadata ?? {}),
          ...encoded.metadata
        }
      },
      chunks
    );
  }
}

import { ContentChunker } from "./chunker.js";
import { ContentEncoder } from "./encoder.js";
import { MultimodalIndexer } from "./indexer.js";
import { LateFusionRanker } from "./ranker.js";
import { HierarchicalRetriever } from "./retriever.js";
import { MemorySchema } from "./schema.js";
import { MultimodalStore } from "./store.js";
import type {
  CrossModalQuery,
  CrossModalResult,
  MemoryInput,
  RecallOptions,
  RetrievalQuery,
  RetrievalResult,
  SchemaDefinition
} from "./types.js";

export * from "./types.js";
export { ContentChunker, ContentEncoder, HierarchicalRetriever, LateFusionRanker, MemorySchema, MultimodalIndexer, MultimodalStore };

export class MultimodalRecall {
  readonly storage: MultimodalStore;
  readonly encoder: ContentEncoder;
  readonly chunker: ContentChunker;
  readonly schema: MemorySchema;
  readonly indexer: MultimodalIndexer;
  readonly retriever: HierarchicalRetriever;
  readonly ranker: LateFusionRanker;

  constructor(options: RecallOptions = {}) {
    this.storage = new MultimodalStore(options.dbPath);
    this.encoder = new ContentEncoder();
    this.chunker = new ContentChunker();
    this.schema = new MemorySchema();
    this.indexer = new MultimodalIndexer(this.storage, this.encoder, this.chunker, this.schema);
    this.ranker = new LateFusionRanker();
    this.retriever = new HierarchicalRetriever(this.storage, this.ranker);
  }

  async storeMemory(memory: MemoryInput): Promise<number> {
    return this.indexer.index(memory);
  }

  async store(memory: MemoryInput): Promise<number> {
    return this.storeMemory(memory);
  }

  async retrieve(query: RetrievalQuery): Promise<RetrievalResult[]> {
    return this.retriever.retrieve(query);
  }

  async crossModal(query: CrossModalQuery): Promise<CrossModalResult[]> {
    return this.retriever.crossModal(query);
  }

  defineSchema(name: string, definition: SchemaDefinition): void {
    this.schema.defineSchema(name, definition);
  }

  listSchemas(): Record<string, SchemaDefinition> {
    return this.schema.listSchemas();
  }

  close(): void {
    this.storage.close();
  }
}

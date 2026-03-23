export type Modality = "text" | "code" | "structured" | "image";

export interface MemoryInput {
  content: string;
  modality: Modality;
  domain?: string;
  tags?: string[];
  schema?: string;
  language?: string;
  imagePath?: string;
  metadata?: Record<string, unknown>;
  weight?: number;
  createdAt?: string;
}

export interface StoredMemory {
  id: number;
  content: string;
  modality: Modality;
  domain: string | null;
  tags: string[];
  schemaName: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  accessCount: number;
  weight: number;
}

export interface ChunkRecord {
  id: number;
  memoryId: number;
  chunkIndex: number;
  chunkContent: string;
  modality: Modality;
}

export interface EncodedContent {
  searchableText: string;
  metadata: Record<string, unknown>;
}

export interface ChunkInput {
  content: string;
  modality: Modality;
  metadata?: Record<string, unknown>;
}

export interface MemoryChunk {
  chunkIndex: number;
  content: string;
}

export interface RetrievalQuery {
  query: string;
  modalities?: Modality[];
  domain?: string;
  limit?: number;
}

export interface RetrievalResult extends StoredMemory {
  score: number;
  chunks: MemoryChunk[];
}

export interface CrossModalQuery {
  query: string;
  sourceModality: Modality;
  targetModality: Modality;
  limit?: number;
}

export interface CrossModalResult extends RetrievalResult {
  sourceContext: RetrievalResult[];
}

export interface SchemaDefinition {
  required: string[];
  optional?: string[];
}

export interface SchemaValidationResult {
  valid: boolean;
  missing: string[];
  unexpected: string[];
}

export interface RecallOptions {
  dbPath?: string;
}

export interface L0Candidate {
  chunkId: number;
  memoryId: number;
  modality: Modality;
  chunkContent: string;
  bm25Score: number;
  createdAt: string;
  weight: number;
}

import Database from "better-sqlite3";
import type { Database as DatabaseHandle } from "better-sqlite3";
import type {
  ChunkRecord,
  L0Candidate,
  MemoryChunk,
  MemoryInput,
  Modality,
  StoredMemory
} from "./types.js";

interface MemoryRow {
  id: number;
  content: string;
  modality: Modality;
  domain: string | null;
  tags: string;
  schema_name: string | null;
  metadata: string;
  created_at: string;
  access_count: number;
  weight: number;
}

interface ChunkRow {
  id: number;
  memory_id: number;
  chunk_index: number;
  chunk_content: string;
  modality: Modality;
}

export class MultimodalStore {
  readonly db: DatabaseHandle;

  constructor(dbPath = ":memory:") {
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.initialize();
  }

  private initialize(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        content TEXT NOT NULL,
        modality TEXT NOT NULL,
        domain TEXT,
        tags TEXT NOT NULL DEFAULT '[]',
        schema_name TEXT,
        metadata TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        access_count INTEGER NOT NULL DEFAULT 0,
        weight REAL NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL,
        chunk_content TEXT NOT NULL,
        modality TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS chunk_fts USING fts5(
        chunk_content,
        content='',
        tokenize='unicode61'
      );

      CREATE INDEX IF NOT EXISTS idx_memories_modality ON memories(modality);
      CREATE INDEX IF NOT EXISTS idx_memories_domain ON memories(domain);
      CREATE INDEX IF NOT EXISTS idx_chunks_memory_id ON chunks(memory_id);
    `);
  }

  async storeMemory(input: MemoryInput, chunks: string[]): Promise<number> {
    const insertMemory = this.db.prepare(`
      INSERT INTO memories (
        content, modality, domain, tags, schema_name, metadata, created_at, weight
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertChunk = this.db.prepare(`
      INSERT INTO chunks (memory_id, chunk_index, chunk_content, modality)
      VALUES (?, ?, ?, ?)
    `);

    const insertFts = this.db.prepare(`
      INSERT INTO chunk_fts (rowid, chunk_content) VALUES (?, ?)
    `);

    const transaction = this.db.transaction((memory: MemoryInput, chunkValues: string[]) => {
      const createdAt = memory.createdAt ?? new Date().toISOString();
      const memoryResult = insertMemory.run(
        memory.content,
        memory.modality,
        memory.domain ?? null,
        JSON.stringify(memory.tags ?? []),
        memory.schema ?? null,
        JSON.stringify({
          ...(memory.metadata ?? {}),
          language: memory.language ?? null,
          imagePath: memory.imagePath ?? null
        }),
        createdAt,
        memory.weight ?? 1
      );

      const memoryId = Number(memoryResult.lastInsertRowid);
      chunkValues.forEach((chunkContent, chunkIndex) => {
        const chunkResult = insertChunk.run(memoryId, chunkIndex, chunkContent, memory.modality);
        insertFts.run(Number(chunkResult.lastInsertRowid), chunkContent);
      });

      return memoryId;
    });

    return transaction(input, chunks);
  }

  async getMemory(memoryId: number): Promise<StoredMemory | null> {
    const row = this.db
      .prepare(`SELECT * FROM memories WHERE id = ?`)
      .get(memoryId) as MemoryRow | undefined;

    return row ? this.mapMemory(row) : null;
  }

  async getMemories(): Promise<StoredMemory[]> {
    const rows = this.db
      .prepare(`SELECT * FROM memories ORDER BY id ASC`)
      .all() as MemoryRow[];

    return rows.map((row) => this.mapMemory(row));
  }

  async getMemoryChunks(memoryId: number): Promise<MemoryChunk[]> {
    const rows = this.db
      .prepare(
        `SELECT chunk_index, chunk_content
         FROM chunks
         WHERE memory_id = ?
         ORDER BY chunk_index ASC`
      )
      .all(memoryId) as Array<{ chunk_index: number; chunk_content: string }>;

    return rows.map((row) => ({
      chunkIndex: row.chunk_index,
      content: row.chunk_content
    }));
  }

  async getChunksForModalities(modality: Modality): Promise<ChunkRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT id, memory_id, chunk_index, chunk_content, modality
         FROM chunks
         WHERE modality = ?
         ORDER BY id ASC`
      )
      .all(modality) as ChunkRow[];

    return rows.map((row) => ({
      id: row.id,
      memoryId: row.memory_id,
      chunkIndex: row.chunk_index,
      chunkContent: row.chunk_content,
      modality: row.modality
    }));
  }

  async searchChunks(query: string, options?: { modalities?: Modality[]; domain?: string; limit?: number }): Promise<L0Candidate[]> {
    const searchTerms = query
      .toLowerCase()
      .split(/[^a-z0-9_]+/i)
      .filter(Boolean);

    if (searchTerms.length === 0) {
      return [];
    }

    const sanitizedQuery = searchTerms.join(" OR ");

    const filters: string[] = [];
    const params: Array<string | number> = [];

    if (options?.modalities && options.modalities.length > 0) {
      filters.push(`m.modality IN (${options.modalities.map(() => "?").join(", ")})`);
      params.push(...options.modalities);
    }

    if (options?.domain) {
      filters.push(`m.domain = ?`);
      params.push(options.domain);
    }

    params.unshift(sanitizedQuery);
    params.push(options?.limit ?? 50);

    const whereClause = filters.length > 0 ? `AND ${filters.join(" AND ")}` : "";
    const rows = this.db
      .prepare(
        `SELECT
          c.id AS chunk_id,
          c.memory_id AS memory_id,
          c.modality AS modality,
          c.chunk_content AS chunk_content,
          (-bm25(chunk_fts)) AS bm25_score,
          m.created_at AS created_at,
          m.weight AS weight
         FROM chunk_fts
         JOIN chunks c ON c.id = chunk_fts.rowid
         JOIN memories m ON m.id = c.memory_id
         WHERE chunk_fts MATCH ?
         ${whereClause}
         ORDER BY bm25(chunk_fts)
         LIMIT ?`
      )
      .all(...params) as Array<{
      chunk_id: number;
      memory_id: number;
      modality: Modality;
      chunk_content: string;
      bm25_score: number;
      created_at: string;
      weight: number;
    }>;

    return rows.map((row) => ({
      chunkId: row.chunk_id,
      memoryId: row.memory_id,
      modality: row.modality,
      chunkContent: row.chunk_content,
      bm25Score: row.bm25_score,
      createdAt: row.created_at,
      weight: row.weight
    }));
  }

  async incrementAccess(memoryId: number): Promise<void> {
    this.db.prepare(`UPDATE memories SET access_count = access_count + 1 WHERE id = ?`).run(memoryId);
  }

  close(): void {
    this.db.close();
  }

  private mapMemory(row: MemoryRow): StoredMemory {
    return {
      id: row.id,
      content: row.content,
      modality: row.modality,
      domain: row.domain,
      tags: JSON.parse(row.tags) as string[],
      schemaName: row.schema_name,
      metadata: JSON.parse(row.metadata) as Record<string, unknown>,
      createdAt: row.created_at,
      accessCount: row.access_count,
      weight: row.weight
    };
  }
}

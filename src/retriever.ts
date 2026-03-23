import type {
  CrossModalQuery,
  CrossModalResult,
  L0Candidate,
  RetrievalQuery,
  RetrievalResult
} from "./types.js";
import { LateFusionRanker } from "./ranker.js";
import { MultimodalStore } from "./store.js";

function recencyBoost(createdAt: string): number {
  const ageMs = Math.max(0, Date.now() - new Date(createdAt).getTime());
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  return Math.max(0, 0.35 - Math.min(ageDays / 30, 0.25));
}

function aggregateByMemory(candidates: Array<L0Candidate & { score: number }>): Array<L0Candidate & { score: number }> {
  const bestByMemory = new Map<number, L0Candidate & { score: number }>();

  for (const candidate of candidates) {
    const existing = bestByMemory.get(candidate.memoryId);
    if (!existing || candidate.score > existing.score) {
      bestByMemory.set(candidate.memoryId, candidate);
    }
  }

  return [...bestByMemory.values()];
}

export class HierarchicalRetriever {
  constructor(
    private readonly store: MultimodalStore,
    private readonly ranker = new LateFusionRanker()
  ) {}

  async retrieve(query: RetrievalQuery): Promise<RetrievalResult[]> {
    const limit = query.limit ?? 5;
    const l0 = await this.store.searchChunks(query.query, {
      modalities: query.modalities,
      domain: query.domain,
      limit: 50
    });

    const l1 = this.rerank(query.query, l0).slice(0, 10);
    const detailed: RetrievalResult[] = [];

    for (const candidate of l1) {
      if (detailed.some((entry) => entry.id === candidate.memoryId)) {
        continue;
      }

      const memory = await this.store.getMemory(candidate.memoryId);
      if (!memory) {
        continue;
      }

      const chunks = await this.store.getMemoryChunks(candidate.memoryId);
      await this.store.incrementAccess(candidate.memoryId);
      detailed.push({
        ...memory,
        score: candidate.score,
        chunks
      });

      if (detailed.length >= limit) {
        break;
      }
    }

    return detailed;
  }

  async crossModal(query: CrossModalQuery): Promise<CrossModalResult[]> {
    const sourceContext = await this.retrieve({
      query: query.query,
      modalities: [query.sourceModality],
      limit: 3
    });

    const expandedTerms = [
      query.query,
      ...sourceContext.flatMap((result) => result.chunks.map((chunk) => chunk.content))
    ].join(" ");

    const candidates = await this.store.searchChunks(expandedTerms, {
      modalities: [query.targetModality],
      limit: 50
    });

    const reranked = aggregateByMemory(
      this.rerank(expandedTerms, candidates)
        .map((candidate) => ({ ...candidate, score: candidate.score + candidate.weight * 0.05 }))
    ).slice(0, query.limit ?? 5);

    const results: CrossModalResult[] = [];
    for (const candidate of reranked) {
      const memory = await this.store.getMemory(candidate.memoryId);
      if (!memory) {
        continue;
      }

      const chunks = await this.store.getMemoryChunks(candidate.memoryId);
      results.push({
        ...memory,
        score: candidate.score,
        chunks,
        sourceContext
      });
    }

    return results;
  }

  private rerank(query: string, candidates: L0Candidate[]): Array<L0Candidate & { score: number }> {
    const lateFusion = this.ranker.rerank(query, candidates);

    return aggregateByMemory(
      lateFusion
        .map((candidate) => {
          const score =
            (candidate.bm25Score + candidate.lateFusionScore) * candidate.weight +
            recencyBoost(candidate.createdAt);

          return {
            ...candidate,
            score
          };
        })
        .sort((left, right) => right.score - left.score)
    ).sort((left, right) => right.score - left.score);
  }
}

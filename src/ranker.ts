import type { L0Candidate } from "./types.js";
import { normalizeWhitespace } from "./encoder.js";

function tokenize(value: string): string[] {
  return normalizeWhitespace(value)
    .toLowerCase()
    .split(/[^a-z0-9_.-]+/i)
    .filter(Boolean);
}

function commonPrefixLength(left: string, right: string): number {
  const max = Math.min(left.length, right.length);
  let index = 0;

  while (index < max && left[index] === right[index]) {
    index += 1;
  }

  return index;
}

function termSimilarity(queryTerm: string, chunkTerm: string): number {
  if (queryTerm === chunkTerm) {
    return 1;
  }

  const prefixLength = commonPrefixLength(queryTerm, chunkTerm);
  if (
    (chunkTerm.startsWith(queryTerm) || queryTerm.startsWith(chunkTerm)) &&
    Math.abs(queryTerm.length - chunkTerm.length) <= 2
  ) {
    return 0.7;
  }

  if (
    prefixLength >= Math.min(queryTerm.length, chunkTerm.length) - 1 &&
    Math.abs(queryTerm.length - chunkTerm.length) <= 2
  ) {
    return 0.7;
  }

  if (chunkTerm.includes(queryTerm) || queryTerm.includes(chunkTerm)) {
    return 0.3;
  }

  return 0;
}

export class LateFusionRanker {
  score(query: string, chunkContent: string): number {
    const queryTerms = tokenize(query);
    const chunkTerms = tokenize(chunkContent);

    if (queryTerms.length === 0 || chunkTerms.length === 0) {
      return 0;
    }

    return queryTerms.reduce((sum, queryTerm) => {
      const matches: number[] = [];
      for (const chunkTerm of chunkTerms) {
        const similarity = termSimilarity(queryTerm, chunkTerm);
        if (similarity > 0) {
          matches.push(similarity);
        }
      }

      if (matches.length === 0) {
        return sum;
      }

      matches.sort((left, right) => right - left);
      const [best, ...supporting] = matches;
      const supportingEvidence = supporting.reduce((support, match) => support + match * 0.15, 0);
      return sum + best + supportingEvidence;
    }, 0);
  }

  rerank(query: string, candidates: L0Candidate[]): Array<L0Candidate & { lateFusionScore: number }> {
    return candidates
      .map((candidate) => ({
        ...candidate,
        lateFusionScore: this.score(query, candidate.chunkContent)
      }))
      .sort((left, right) => right.lateFusionScore - left.lateFusionScore);
  }
}

export { termSimilarity, tokenize };

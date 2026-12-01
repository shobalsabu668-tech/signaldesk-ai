import type { RunbookInput } from "./contracts";
import { redactSecrets } from "./redaction";

const STOP_WORDS = new Set([
  "about",
  "after",
  "agent",
  "from",
  "have",
  "into",
  "that",
  "their",
  "there",
  "this",
  "with",
  "when",
  "where",
  "which",
  "while",
  "would",
  "your",
  "what",
  "were",
  "will",
]);

export interface RunbookMatch {
  runbookId: string;
  evidenceId: string;
  title: string;
  score: number;
  snippet: string;
  tags: string[];
}

function tokenize(value: string): string[] {
  return (value.toLocaleLowerCase().match(/[\p{L}\p{N}_-]{2,}/gu) ?? []).filter(
    (token) => !STOP_WORDS.has(token),
  );
}

function evidenceId(index: number): string {
  return `RUNBOOK-${String(index + 1).padStart(3, "0")}`;
}

function matchedSnippet(text: string, queryTerms: string[], maxLength = 700): string {
  const lower = text.toLocaleLowerCase();
  const firstMatch = queryTerms
    .map((term) => lower.indexOf(term))
    .filter((position) => position >= 0)
    .sort((a, b) => a - b)[0];

  if (firstMatch === undefined || text.length <= maxLength) return text.slice(0, maxLength);
  const start = Math.max(0, firstMatch - Math.floor(maxLength / 4));
  const end = Math.min(text.length, start + maxLength);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/**
 * Small-corpus BM25-style ranking for local runbooks. It is deterministic and
 * returns only supplied documents; it does not fetch or infer new sources.
 */
export function retrieveRunbooks(
  query: string,
  documents: readonly RunbookInput[],
  limit = 5,
): RunbookMatch[] {
  if (documents.length === 0 || limit <= 0) return [];

  const queryTerms = [...new Set(tokenize(query))];
  if (queryTerms.length === 0) return [];

  const corpus = documents.map((document) => {
    const safeTitle = redactSecrets(document.title).text;
    const safeContent = redactSecrets(document.content).text;
    const safeTags = document.tags.map((tag) => redactSecrets(tag).text);
    const searchable = `${safeTitle} ${safeTags.join(" ")} ${safeContent}`;
    const tokens = tokenize(searchable);
    const frequency = new Map<string, number>();
    for (const token of tokens) frequency.set(token, (frequency.get(token) ?? 0) + 1);
    return {
      document,
      safeTitle,
      safeContent,
      safeTags,
      tokens,
      frequency,
    };
  });

  const averageLength =
    corpus.reduce((sum, row) => sum + row.tokens.length, 0) / corpus.length || 1;
  const k1 = 1.2;
  const b = 0.75;

  return corpus
    .map((row, index) => {
      let score = 0;
      for (const term of queryTerms) {
        const frequency = row.frequency.get(term) ?? 0;
        if (frequency === 0) continue;
        const documentFrequency = corpus.reduce(
          (count, candidate) => count + Number(candidate.frequency.has(term)),
          0,
        );
        const inverseDocumentFrequency = Math.log(
          1 + (corpus.length - documentFrequency + 0.5) / (documentFrequency + 0.5),
        );
        const denominator =
          frequency + k1 * (1 - b + b * (row.tokens.length / averageLength));
        score += inverseDocumentFrequency * ((frequency * (k1 + 1)) / denominator);
      }

      const titleTerms = new Set(tokenize(row.safeTitle));
      score += queryTerms.reduce((sum, term) => sum + (titleTerms.has(term) ? 1.2 : 0), 0);
      const exactPhrase = query.trim().length >= 5 && row.safeContent.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
      if (exactPhrase) score += 1;

      const maxPossible = queryTerms.reduce((sum, term) => {
        const documentFrequency = corpus.reduce(
          (count, candidate) => count + Number(candidate.frequency.has(term)),
          0,
        );
        return sum + Math.log(1 + (corpus.length - documentFrequency + 0.5) / (documentFrequency + 0.5)) * 2.2;
      }, 0);
      const normalizedScore = maxPossible > 0 ? Math.min(1, score / maxPossible) : 0;

      return {
        runbookId: row.document.id,
        evidenceId: evidenceId(index),
        title: row.safeTitle,
        score: Number(normalizedScore.toFixed(4)),
        snippet: matchedSnippet(row.safeContent, queryTerms),
        tags: row.safeTags,
      } satisfies RunbookMatch;
    })
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, Math.min(limit, 10));
}

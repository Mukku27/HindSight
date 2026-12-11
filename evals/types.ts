import type { EntryCategory, Sentiment } from "../src/types/index.js";

export interface GoldClassification {
  id: string;
  text: string;
  category: EntryCategory;
  sentiment: Sentiment;
}

export interface ClassificationMiss {
  id: string;
  field: "category" | "sentiment";
  expected: string;
  predicted: string;
}

export interface ClassificationReport {
  categoryAccuracy: number;
  categoryMacroF1: number;
  sentimentAccuracy: number;
  total: number;
  misses: ClassificationMiss[];
}

export type RetrievalTrack = "lexical" | "paraphrase";

export interface RetrievalEntryFixture {
  id: string;
  text: string;
  category: EntryCategory;
  sentiment: Sentiment;
  tags: string[];
}

export interface RetrievalQueryFixture {
  id: string;
  query: string;
  relevant: string[];
  track: RetrievalTrack;
}

export interface RetrievalFixture {
  entries: RetrievalEntryFixture[];
  queries: RetrievalQueryFixture[];
}

export interface QueryScore {
  id: string;
  query: string;
  track: RetrievalTrack;
  recallAt3: number;
  recallAt5: number;
  reciprocalRank: number;
  semanticRecallAt5: number;
  hybridIds: string[];
  semanticIds: string[];
}

export interface RetrievalReport {
  lexicalRecallAt3: number;
  lexicalRecallAt5: number;
  lexicalMrr: number;
  paraphraseRecallAt5: number;
  queries: QueryScore[];
}

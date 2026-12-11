# Evals

Offline scores for HindSight's local journal model and hybrid search. Nothing in this folder calls Groq, Gemini, Neon, or iMessage. The product name in a reply is HindSight. The reflection command scored here is still `reflect`.

```bash
bun run eval
```

The command prints a report and exits non-zero when a gated score drops below `evals/floors.ts`. Those floors are the current local baseline, cut off at three decimal places. They are a regression lock. A higher score still passes.

## Classification

`evals/fixtures/classification.json` has 30 labeled entries, at least two per category. Twenty use a cue the local rules already look for. Ten are paraphrases or mixed-sentiment notes, labeled the way a person would label them.

The runner calls `classifyText`, then `sanitizeClassification`, which is the same path `HeuristicModel` uses before a row is stored. Reported metrics:

- category accuracy
- category macro-F1, averaged over categories that appear in the gold labels
- sentiment accuracy

Misses are printed with the gold label and the prediction. One stable miss is `wonder-streak`: the rule list treats `won` as a substring, so "wonder" is scored as a win.

## Retrieval

`evals/fixtures/retrieval.json` is a fixed corpus. Entries are embedded with `HashEmbedder` at 768 dimensions and stored in `MemoryStore` under the model name `eval-hash-v1`. Each query is run through `Retrieval.hybridSearch` and `Retrieval.semanticSearch`.

Lexical queries are gated on Recall@5 and mean reciprocal rank. Two of them isolate a single leg of hybrid search:

- `q-onboarding` is a long note. One shared token falls below the 0.3 cosine cutoff, so semantic search misses it and the keyword leg returns it.
- `q-flaky` asks for "flaky pipeline", which is not a substring of the note. Keyword search misses it and the embedding leg returns it.

`q-burnout` is a paraphrase with no shared tokens. It is printed as paraphrase recall and is not part of the floor. The hashing embedder does not retrieve paraphrases.

## Files

| File          | Role                                          |
| ------------- | --------------------------------------------- |
| `metrics.ts`  | Accuracy, macro-F1, Recall@K, reciprocal rank |
| `classify.ts` | Classification report                         |
| `retrieve.ts` | Hybrid retrieval report                       |
| `floors.ts`   | Gated minimums                                |
| `run.ts`      | CLI                                           |

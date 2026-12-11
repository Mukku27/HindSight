# Offline Eval Suite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add a deterministic, offline eval that reports classification accuracy and hybrid retrieval quality, and fails CI when those scores fall below the locked local baseline.

**Architecture:** Pure metric functions live in `evals/metrics.ts`. Fixture JSON holds labeled journal text and retrieval judgments. `evals/classify.ts` scores `classifyText` (the same function the local model uses). `evals/retrieve.ts` inserts the corpus into `MemoryStore` with `HashEmbedder` vectors and scores `Retrieval.hybridSearch` against `Retrieval.semanticSearch`. `evals/run.ts` prints the report and exits non-zero below `evals/floors.ts`. No Groq, Gemini, Neon, or iMessage calls.

**Tech Stack:** Bun, TypeScript, existing `bun:test` runner, Biome, GitHub Actions.

## Global Constraints

- Offline only. The suite must pass with no API keys and no database.
- Score the production local path: `classifyText` and `Retrieval.hybridSearch` on `MemoryStore`. Do not add a second classifier or a second ranker for the eval.
- Do not change heuristic rules, prompts, or search fusion in this work. The suite measures the current system.
- Floors are a regression lock on the measured local baseline, not a quality target. Round each floor down to 3 decimal places from the measured score.
- Lexical retrieval queries are gated. Paraphrase queries are reported and excluded from the gate, because the hashing embedder does not retrieve paraphrases.
- Keep the hard classification rows in the fixture. Do not drop a miss to raise the score.
- Match existing style: ES modules, strict TypeScript, semicolons, double quotes, Biome line width 100.
- Documentation rename and README rewrite stay out of scope except the lines that would otherwise describe CI incorrectly.

---

### Task 1: Metric functions

**Files:**
- Create: `evals/metrics.ts`
- Test: `tests/eval-metrics.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `accuracy(expected: readonly string[], predicted: readonly string[]): number`
  - `macroF1(expected: readonly string[], predicted: readonly string[]): number` — unweighted mean of per-class F1 over labels that appear in `expected`. Precision and recall are 0 when their denominator is 0, and F1 is 0 when precision + recall is 0.
  - `recallAtK(relevant: readonly string[], ranked: readonly string[], k: number): number`
  - `reciprocalRank(relevant: readonly string[], ranked: readonly string[]): number`
  - `mean(values: readonly number[]): number`
  - Empty inputs and `k < 1` throw.

- [x] Write failing tests for accuracy `2/3`, macro-F1 `2/3` on labels `cat/cat/dog` vs `cat/dog/dog`, recall@2 `0.5` and recall@3 `1` for relevant `{a,b}` ranked `[a,c,b]`, MRR `1/3` and `0`, and throws on empty input.
- [x] Run `bun test tests/eval-metrics.test.ts` and confirm it fails because the module is missing.
- [x] Implement `evals/metrics.ts`.
- [x] Re-run the test and confirm it passes.

### Task 2: Classification eval

**Files:**
- Create: `evals/types.ts`, `evals/fixture.ts`, `evals/classify.ts`, `evals/fixtures/classification.json`
- Test: `tests/eval-classify.test.ts`

**Interfaces:**
- Consumes: `accuracy`, `macroF1`, `classifyText`
- Produces:
  - `parseClassificationCases(raw: unknown): GoldClassification[]`
  - `evaluateClassification(cases, classify): Promise<ClassificationReport>`
  - `ClassificationReport` fields: `categoryAccuracy`, `categoryMacroF1`, `sentimentAccuracy`, `total`, `misses` (`id`, `field`, `expected`, `predicted`)

Fixture rules:
- 30 rows. Every category appears at least twice.
- 20 rows use the cue the local rules already key on.
- 10 rows are paraphrases or mixed-sentiment conflicts, with the human label, not the rule label.
- Invalid category, sentiment, duplicate id, or empty text throws at parse time.

- [x] Write a test that a one-row fixture scores accuracy 1, a bad category throws, and the checked-in fixture still contains the paraphrase id `closed-auth`.
- [x] Run the test and confirm failure.
- [x] Implement the parser, runner, and fixture.
- [x] Re-run and confirm pass. Record the measured scores for Task 4.

### Task 3: Hybrid retrieval eval

**Files:**
- Create: `evals/retrieve.ts`, `evals/fixtures/retrieval.json`
- Modify: `evals/fixture.ts`
- Test: `tests/eval-retrieval.test.ts`

**Interfaces:**
- Consumes: `MemoryStore`, `HashEmbedder`, `Retrieval`, `recallAtK`, `reciprocalRank`, `mean`
- Produces:
  - `parseRetrievalFixture(raw: unknown): RetrievalFixture`
  - `evaluateRetrieval(fixture, options?: { dimensions?: number }): Promise<RetrievalReport>`
  - Per query: `track` (`lexical` | `paraphrase`), `recallAt3`, `recallAt5`, `reciprocalRank`, `semanticRecallAt5`, ranked fixture ids
  - Report means `lexicalRecallAt3`, `lexicalRecallAt5`, `lexicalMrr`, `paraphraseRecallAt5` use only their track. Default embedder width is 768 and the model name is `eval-hash-v1`.

Fixture rules:
- One sender, fixed timestamps, embeddings stored with the eval model name.
- Include `q-flaky` (`flaky pipeline`): the words are not a substring, so only the semantic leg can find `ci-flake`.
- Include `q-onboarding` (`onboarding`): the entry is long enough that one shared token scores at or below 0.3, so only the keyword leg can find it.
- Include `q-burnout` on the paraphrase track. It is reported and not gated.
- Relevant ids must exist. Unknown track throws.

- [x] Write tests: paraphrase rows do not dilute the lexical mean; on the checked-in fixture, `q-onboarding` has semantic recall 0 and hybrid recall 1; `q-flaky` has hybrid recall 1.
- [x] Run the test and confirm failure.
- [x] Implement the parser, corpus insert, and both search calls.
- [x] If `q-onboarding` is still above 0.3, lengthen that entry with more unique tokens and re-run. Do not lower `MIN_SCORE`.

### Task 4: Lock floors, CLI, and CI

**Files:**
- Create: `evals/floors.ts`, `evals/report.ts`, `evals/run.ts`, `evals/README.md`
- Modify: `package.json`, `tsconfig.json`, `biome.json`, `.github/workflows/ci.yml`, `README.md` (Development paragraph only), `CONTRIBUTING.md` (scripts table only)
- Test: `tests/eval-suite.test.ts`

**Interfaces:**
- Consumes: both reports and `FLOORS`
- Produces: `meetsFloors(classification, retrieval): boolean`, `bun run eval`, exit code 1 below the floor

Floors, each `Math.floor(measured * 1000) / 1000`:
- `categoryAccuracy`
- `categoryMacroF1`
- `sentimentAccuracy`
- `lexicalRecallAt5`
- `lexicalMrr`

- [x] Run `bun run evals/run.ts` once floors exist and paste the measured report into `evals/floors.ts`.
- [x] Assert `meetsFloors` on the real fixtures and that dropping category accuracy below the floor fails the check.
- [x] Add `bun run eval` to CI after `bun test`.
- [x] Run `bun run check` and `bun run eval`.

## Self-review

- Classification accuracy, macro-F1, sentiment accuracy, hybrid Recall@5, and MRR each have a task.
- Paraphrase retrieval is reported and explicitly excluded from the gate.
- Hybrid lift is tested from both directions (keyword-only and semantic-only).
- No cloud provider, no classifier rewrite, no repo rename.

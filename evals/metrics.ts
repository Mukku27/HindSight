export function accuracy(expected: readonly string[], predicted: readonly string[]): number {
  assertSameLength(expected, predicted, "accuracy");
  let correct = 0;
  for (let i = 0; i < expected.length; i++) {
    if (expected[i] === predicted[i]) correct++;
  }
  return correct / expected.length;
}

/** Unweighted mean of per-class F1. Classes are those that appear in `expected`. */
export function macroF1(expected: readonly string[], predicted: readonly string[]): number {
  assertSameLength(expected, predicted, "macroF1");
  const labels = [...new Set(expected)];
  let sum = 0;
  for (const label of labels) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let i = 0; i < expected.length; i++) {
      const gold = expected[i];
      const pred = predicted[i];
      if (pred === label && gold === label) tp++;
      else if (pred === label && gold !== label) fp++;
      else if (pred !== label && gold === label) fn++;
    }
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    sum += f1;
  }
  return sum / labels.length;
}

export function recallAtK(
  relevant: readonly string[],
  ranked: readonly string[],
  k: number,
): number {
  if (k < 1) throw new Error("k must be >= 1");
  const gold = uniqueRelevant(relevant);
  const hit = new Set(ranked.slice(0, k));
  let found = 0;
  for (const id of gold) {
    if (hit.has(id)) found++;
  }
  return found / gold.size;
}

export function reciprocalRank(relevant: readonly string[], ranked: readonly string[]): number {
  const gold = uniqueRelevant(relevant);
  for (let i = 0; i < ranked.length; i++) {
    const id = ranked[i];
    if (id !== undefined && gold.has(id)) return 1 / (i + 1);
  }
  return 0;
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) throw new Error("mean requires values");
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

function assertSameLength(
  expected: readonly string[],
  predicted: readonly string[],
  name: string,
): void {
  if (expected.length === 0) throw new Error(`${name} requires at least one label`);
  if (expected.length !== predicted.length) {
    throw new Error(`${name} expected ${expected.length} labels but received ${predicted.length}`);
  }
}

function uniqueRelevant(relevant: readonly string[]): Set<string> {
  const gold = new Set(relevant.filter((id) => id.length > 0));
  if (gold.size === 0) throw new Error("requires relevant ids");
  return gold;
}

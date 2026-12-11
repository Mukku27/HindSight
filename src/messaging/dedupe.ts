/** Returns false when `id` was already seen. Caps the set so a long-running watcher stays bounded. */
export function rememberId(seen: Set<string>, id: string, max = 500): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  if (seen.size <= max) return true;

  const keep = Array.from(seen).slice(-Math.floor(max / 2));
  seen.clear();
  for (const item of keep) seen.add(item);
  return true;
}

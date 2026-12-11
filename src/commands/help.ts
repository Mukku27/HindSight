export function handleHelp(): string {
  return [
    "HindSight — your journal that texts back.",
    "",
    "Just text me anything to log it.",
    "",
    "Commands:",
    "reflect (r) — patterns and insights from recent entries",
    "week (w) — narrative summary of your week",
    "search <topic> (s) — find past entries",
    "mood (m) — your emotional arc over 14 days",
    "streak — your logging consistency",
    "tags — your most frequent themes",
    "help (h) — this message",
  ].join("\n");
}

export function handleHelp(): string {
  return [
    "Reflect — your journal that texts back.",
    "",
    "Just text me anything to log it.",
    "",
    "Commands:",
    "reflect — patterns & insights from recent entries",
    "week — narrative summary of your week",
    "search <topic> — find past entries",
    "mood — your emotional arc over 14 days",
    "streak — your logging consistency",
    "tags — your most frequent themes",
    "help — this message",
  ].join("\n");
}

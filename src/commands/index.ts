import type { CommandName, ParsedCommand } from "../types/index.js";

const COMMAND_MAP: Record<string, CommandName> = {
  reflect: "reflect",
  r: "reflect",
  week: "week",
  w: "week",
  weekly: "week",
  search: "search",
  s: "search",
  find: "search",
  mood: "mood",
  m: "mood",
  streak: "streak",
  tags: "tags",
  help: "help",
  h: "help",
  "?": "help",
};

export function parseCommand(text: string): ParsedCommand {
  const trimmed = text.trim().toLowerCase();

  // check for exact command match
  if (COMMAND_MAP[trimmed]) {
    return { name: COMMAND_MAP[trimmed], args: "" };
  }

  // check for command with args (e.g., "search productivity")
  const spaceIdx = trimmed.indexOf(" ");
  if (spaceIdx > 0) {
    const cmd = trimmed.slice(0, spaceIdx);
    const args = text
      .trim()
      .slice(spaceIdx + 1)
      .trim();
    if (COMMAND_MAP[cmd]) {
      return { name: COMMAND_MAP[cmd], args };
    }
  }

  // default: treat as a journal log entry
  return { name: "log", args: text.trim() };
}

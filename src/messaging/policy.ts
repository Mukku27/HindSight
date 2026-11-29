import { addressesMatch } from "../utils/phone.js";
import type { InboundMessage } from "./types.js";

export type RejectReason = "empty" | "self" | "reaction" | "group" | "filtered";

export function rejectReason(message: InboundMessage, watcherPhone?: string): RejectReason | null {
  if (!message.text?.trim()) return "empty";
  if (message.isFromMe) return "self";
  if (message.isReaction) return "reaction";
  if (message.isGroupChat) return "group";
  if (watcherPhone && !addressesMatch(message.sender, watcherPhone)) return "filtered";
  return null;
}

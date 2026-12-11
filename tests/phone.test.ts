import { describe, expect, test } from "bun:test";
import { rememberId } from "../src/messaging/dedupe.js";
import { rejectReason } from "../src/messaging/policy.js";
import type { InboundMessage } from "../src/messaging/types.js";
import { addressesMatch, normalizeAddress, redactAddress } from "../src/utils/phone.js";
import { redactSecrets } from "../src/utils/redact.js";

function message(overrides: Partial<InboundMessage> = {}): InboundMessage {
  return {
    id: "1",
    sender: "+1 (555) 123-4500",
    text: "hello there",
    isFromMe: false,
    isReaction: false,
    isGroupChat: false,
    ...overrides,
  };
}

describe("address policy", () => {
  test("matches phone numbers with different formatting", () => {
    expect(addressesMatch("+1 (555) 123-4500", "+15551234500")).toBe(true);
    expect(addressesMatch("a@example.com", "A@example.com")).toBe(true);
    expect(addressesMatch("+15551234500", "+15559999999")).toBe(false);
  });

  test("normalizes phone numbers and emails into canonical storage keys", () => {
    expect(normalizeAddress("+1 (555) 123-4500")).toBe("+15551234500");
    expect(normalizeAddress("1-555-123-4500")).toBe("+15551234500");
    expect(normalizeAddress("Ada@Example.COM ")).toBe("ada@example.com");
    expect(normalizeAddress("local")).toBe("local");
  });

  test("redacts senders and secrets", () => {
    expect(redactAddress("+15551234500")).toBe("•••00");
    expect(redactAddress("ada@example.com")).toBe("a•••@example.com");
    expect(redactAddress("local")).toBe("local");
    expect(
      redactSecrets("failed for postgresql://user:secret@host/db", [
        "postgresql://user:secret@host/db",
      ]),
    ).toBe("failed for [redacted]");
  });

  test("drops groups, reactions, self messages, and other senders", () => {
    expect(rejectReason(message({ isGroupChat: true }))).toBe("group");
    expect(rejectReason(message({ isReaction: true }))).toBe("reaction");
    expect(rejectReason(message({ isFromMe: true }))).toBe("self");
    expect(rejectReason(message({ text: "  " }))).toBe("empty");
    expect(rejectReason(message(), "+15559999999")).toBe("filtered");
    expect(rejectReason(message(), "+15551234500")).toBeNull();
  });

  test("dedupes ids and bounds the set", () => {
    const seen = new Set<string>();
    expect(rememberId(seen, "a", 4)).toBe(true);
    expect(rememberId(seen, "a", 4)).toBe(false);
    for (const id of ["b", "c", "d", "e"]) rememberId(seen, id, 4);
    expect(seen.has("e")).toBe(true);
    expect(seen.size).toBeLessThanOrEqual(3);
  });
});

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Normalize a sender handle so formatting differences map to the same storage key.
 * Emails are lowercased; phone numbers with 7+ digits become `+<digits>`.
 */
export function normalizeAddress(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes("@")) return trimmed.toLowerCase();

  const digits = digitsOnly(trimmed);
  if (digits.length >= 7) return `+${digits}`;
  return trimmed;
}

/**
 * Match a configured watcher address to the sender Photon reports.
 * Phone numbers compare on their digits so formatting differences still match.
 */
export function addressesMatch(actual: string, expected: string): boolean {
  if (actual.trim().toLowerCase() === expected.trim().toLowerCase()) return true;

  const actualDigits = digitsOnly(actual);
  const expectedDigits = digitsOnly(expected);
  if (actualDigits.length < 7 || expectedDigits.length < 7) return false;
  return (
    actualDigits === expectedDigits ||
    actualDigits.endsWith(expectedDigits) ||
    expectedDigits.endsWith(actualDigits)
  );
}

export function redactAddress(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "unknown";

  if (trimmed.includes("@")) {
    const [name, domain] = trimmed.split("@");
    const initial = name?.slice(0, 1) || "•";
    return `${initial}•••@${domain || "redacted"}`;
  }

  const digits = digitsOnly(trimmed);
  if (digits.length >= 7) return `•••${digits.slice(-2)}`;
  return trimmed;
}

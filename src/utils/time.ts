export function daysAgo(days: number): number {
  return Date.now() - days * 24 * 60 * 60 * 1000;
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(diff / 86_400_000);

  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return formatDate(ts);
}

export function localDay(ts: number): string {
  const date = new Date(ts);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function streakDays(timestamps: number[], now = Date.now()): number {
  if (timestamps.length === 0) return 0;

  const uniqueDays = new Set(timestamps.map(localDay));
  const today = localDay(now);
  let streak = 0;
  const cursor = new Date(now);

  while (true) {
    const dateStr = localDay(cursor.getTime());
    if (uniqueDays.has(dateStr)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (dateStr === today && streak === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

export function daysBetween(a: number, b: number): number {
  return Math.floor(Math.abs(a - b) / 86_400_000);
}

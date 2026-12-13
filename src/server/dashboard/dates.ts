const DAY_MS = 24 * 60 * 60 * 1000;
const OFFSET_MS = 5 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function guayaquilToday(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts;
}

function parseDate(value: string) {
  if (!DATE_PATTERN.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    return null;
  }
  return timestamp;
}

export function parseGuayaquilRange(from: string, to: string) {
  const fromDate = parseDate(from);
  const toDate = parseDate(to);
  if (fromDate === null || toDate === null || toDate < fromDate) return null;
  const days = (toDate - fromDate) / DAY_MS + 1;
  if (days > 366) return null;
  return {
    from: fromDate + OFFSET_MS,
    to: toDate + DAY_MS + OFFSET_MS,
  };
}

export function todayGuayaquilRange(now = Date.now()) {
  const today = guayaquilToday(now);
  return parseGuayaquilRange(today, today)!;
}

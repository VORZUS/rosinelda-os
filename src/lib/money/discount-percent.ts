/** Parse a user-entered percentage (up to two decimal places) without floats. */
export function parsePercentToBasisPoints(value: string): number | null {
  const normalized = value.trim();
  const match = /^(0|[1-9]\d{0,2})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return null;
  const whole = Number(match[1]);
  if (whole > 100 || (whole === 100 && match[2] && Number(match[2]) !== 0)) return null;
  return whole * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

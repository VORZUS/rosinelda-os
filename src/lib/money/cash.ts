export function parseCashCents(value: string): number | null {
  const input = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:[.,]\d{1,2})?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(/[.,]/);
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

import { uiLocale } from "@/lib/i18n";
/** Format integer satang as Thai baht, optionally hiding private figures. */
export function money(satang: number, hidden = false, decimals = false): string {
  if (hidden) return "••,•••";
  return new Intl.NumberFormat(uiLocale(), {
    style: "currency",
    currency: "THB",
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(satang / 100);
}

/** Format an ISO calendar date without browser timezone conversion. */
export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat(uiLocale(), {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${iso}T12:00:00+07:00`));
}

/** Keep the year visible on charts spanning multiple years and in every tooltip. */
export function chartDate(iso: string, includeYear = true): string {
  return new Intl.DateTimeFormat(uiLocale(), {
    day: "numeric",
    month: "short",
    ...(includeYear ? { year: "numeric" as const } : {}),
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${iso}T12:00:00+07:00`));
}

/** Label a selected calendar month using the Thai Buddhist calendar. */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat(uiLocale(), {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${month}-01T12:00:00+07:00`));
}

/** Convert user-entered baht into exact satang; reject exponent and negative input. */
export function parseBaht(value: string): number | null {
  const normalized = value.replaceAll(",", "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const satang = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(satang) ? satang : null;
}

/** Bound display progress while retaining the uncapped actual figure in labels. */
export function progress(value: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(100, (value / total) * 100)) : 0;
}

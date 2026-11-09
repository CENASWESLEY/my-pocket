import { parseCsvRows, validIsoDate } from "@/features/finance/services/csv";
import type { InvestmentAsset, InvestmentEntry, InvestmentLedger } from "../types";

export const SIDES = {
  Buy: "ซื้อ",
  Sell: "ขาย",
  Dividend: "ปันผล / ปรับปันผล",
  Deposit: "ฝากเงิน",
  Withdrawal: "ถอนเงิน",
};
export const EMPTY_LEDGER: InvestmentLedger = { entries: [], assets: [] };
const currencies = /^[A-Z]{3}$/;
const symbols = /^[A-Z0-9$][A-Z0-9:._$\/-]{0,79}$/;
const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e12;

/** Preserve the file's wall-clock timestamp without inventing a timezone. */
export function validTime(time: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(time) &&
    validIsoDate(time.slice(0, 10)) &&
    +time.slice(11, 13) < 24 &&
    +time.slice(14, 16) < 60 &&
    +time.slice(17, 19) < 60
  );
}

/** Validate backups and manual edits through the same ledger boundary. */
export function isInvestmentEntry(value: unknown): value is InvestmentEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as InvestmentEntry;
  const trade = e.side === "Buy" || e.side === "Sell";
  return (
    typeof e.id === "string" &&
    !!e.id &&
    typeof e.symbol === "string" &&
    symbols.test(e.symbol) &&
    Object.hasOwn(SIDES, e.side) &&
    finite(e.quantity) &&
    (e.side === "Dividend" || e.quantity > 0) &&
    finite(e.price) &&
    (trade ? e.price > 0 : e.price === 0) &&
    finite(e.commission) &&
    e.commission >= 0 &&
    typeof e.currency === "string" &&
    currencies.test(e.currency) &&
    typeof e.time === "string" &&
    validTime(e.time) &&
    typeof e.note === "string" &&
    (e.sourceKey === undefined || typeof e.sourceKey === "string") &&
    (e.side === "Deposit" || e.side === "Withdrawal" ? e.symbol === "$CASH" : e.symbol !== "$CASH")
  );
}

/** Older finance backups may omit this optional feature entirely. */
export function isInvestmentLedger(value: unknown): value is InvestmentLedger {
  if (!value || typeof value !== "object") return false;
  const ledger = value as InvestmentLedger;
  return (
    Array.isArray(ledger.entries) &&
    ledger.entries.every(isInvestmentEntry) &&
    new Set(ledger.entries.map((e) => e.id)).size === ledger.entries.length &&
    Array.isArray(ledger.assets) &&
    ledger.assets.every(
      (a) =>
        a &&
        typeof a.symbol === "string" &&
        symbols.test(a.symbol) &&
        a.symbol !== "$CASH" &&
        typeof a.currency === "string" &&
        currencies.test(a.currency) &&
        typeof a.name === "string" &&
        typeof a.note === "string" &&
        ((a.price === undefined && a.priceDate === undefined) ||
          (finite(a.price) &&
            a.price >= 0 &&
            typeof a.priceDate === "string" &&
            validIsoDate(a.priceDate))),
    ) &&
    new Set(ledger.assets.map(assetKey)).size === ledger.assets.length
  );
}

/** Keep exchange and currency in identity to avoid merging unrelated instruments. */
export function assetKey(asset: { symbol: string; currency: string }): string {
  return `${asset.currency}|${asset.symbol}`;
}
export function entryKey(e: InvestmentEntry): string {
  return JSON.stringify([e.symbol, e.side, e.quantity, e.price, e.commission, e.time, e.currency]);
}

/** Parse the original Watchlist schema and MONETA exports, retaining cash and dividends. */
export function parseInvestmentCsv(text: string, defaultCurrency: string) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error("ไฟล์ต้องมีหัวตารางและอย่างน้อย 1 รายการ");
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) throw new Error("หัวคอลัมน์ซ้ำ กรุณาตรวจไฟล์");
  for (const h of ["symbol", "side", "qty", "fill price", "commission", "closing time"])
    if (!headers.includes(h)) throw new Error(`ไม่พบคอลัมน์ ${h}`);
  const entries: InvestmentEntry[] = [],
    errors: string[] = [];
  let assumedCurrency = 0;
  rows.slice(1).forEach((cells, i) => {
    const get = (h: string) => (cells[headers.indexOf(h)] ?? "").trim();
    const side = Object.keys(SIDES).find(
      (s) => s.toLowerCase() === get("side").toLowerCase(),
    ) as InvestmentEntry["side"];
    const rawCurrency = get("currency");
    const numeric = (s: string, empty = false) =>
      s === ""
        ? empty
          ? 0
          : NaN
        : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)
          ? Number(s)
          : NaN;
    const entry: InvestmentEntry = {
      id: get("id") || crypto.randomUUID(),
      symbol: get("symbol").toUpperCase(),
      side,
      quantity: numeric(get("qty")),
      price: numeric(get("fill price"), side !== "Buy" && side !== "Sell"),
      commission: numeric(get("commission"), true),
      time: get("closing time")
        .replace(" ", "T")
        .replace(/^(\d{4}-\d{2}-\d{2})$/, "$1T00:00:00"),
      currency: (rawCurrency || defaultCurrency).toUpperCase(),
      note: get("note"),
    };
    if (cells.length !== headers.length || !isInvestmentEntry(entry)) {
      errors.push(`แถว ${i + 2}: ตรวจ Symbol, Side, Qty, ราคา, สกุลเงิน และวันที่`);
      return;
    }
    if (!rawCurrency) assumedCurrency++;
    entry.sourceKey = entryKey(entry);
    entries.push(entry);
  });
  // Ascending file dates; reverse equal timestamps because Watchlist exports newest first.
  if (!headers.includes("id")) entries.reverse();
  entries.sort((a, b) => a.time.localeCompare(b.time));
  return { entries, errors, assumedCurrency };
}

/** Compare occurrence counts so identical legitimate fills survive a first import. */
export function mergeInvestmentEntries(existing: InvestmentEntry[], incoming: InvestmentEntry[]) {
  const counts = new Map<string, number>(),
    seen = new Map<string, number>();
  const ids = new Set(existing.map((e) => e.id));
  existing.forEach((e) => {
    const key = e.sourceKey || entryKey(e);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  let duplicates = 0;
  const added = incoming.filter((e) => {
    const key = e.sourceKey || entryKey(e),
      occurrence = (seen.get(key) || 0) + 1;
    seen.set(key, occurrence);
    if (ids.has(e.id) || occurrence <= (counts.get(key) || 0)) {
      duplicates++;
      return false;
    }
    ids.add(e.id);
    return true;
  });
  return { added, duplicates };
}

export interface Position extends InvestmentAsset {
  quantity: number;
  cost: number;
  average: number;
  realized: number;
  dividends: number;
  lastPrice?: number;
  lastTime?: string;
  marketValue?: number;
  unrealized?: number;
  incomplete: boolean;
  entries: InvestmentEntry[];
}

/** Weighted-average cost with fees; unknown opening inventory never becomes invented profit. */
export function positions(ledger: InvestmentLedger): Position[] {
  const groups = new Map<string, Position>();
  const ensure = (a: InvestmentAsset) => {
    const key = assetKey(a);
    if (!groups.has(key))
      groups.set(key, {
        ...a,
        quantity: 0,
        cost: 0,
        average: 0,
        realized: 0,
        dividends: 0,
        incomplete: false,
        entries: [],
      });
    return groups.get(key)!;
  };
  ledger.assets.forEach(ensure);
  const sorted = [...ledger.entries].sort((a, b) => a.time.localeCompare(b.time));
  for (const e of sorted) {
    if (e.symbol === "$CASH") continue;
    const p = ensure({
      symbol: e.symbol,
      currency: e.currency,
      name: e.symbol.split(":").at(-1)!,
      note: "",
    });
    p.entries.push(e);
    if (e.side === "Dividend") {
      p.dividends += e.quantity - e.commission;
      continue;
    }
    if (e.side === "Buy") {
      p.quantity += e.quantity;
      p.cost += e.quantity * e.price + e.commission;
    }
    if (e.side === "Sell") {
      const avg = p.quantity > 1e-8 ? p.cost / p.quantity : 0;
      if (e.quantity > p.quantity + 1e-8) p.incomplete = true;
      p.quantity -= e.quantity;
      p.cost -= e.quantity * avg;
      p.realized += e.quantity * (e.price - avg) - e.commission;
    }
    if (Math.abs(p.quantity) < 1e-8) {
      p.quantity = 0;
      p.cost = 0;
    }
    p.lastPrice = e.price;
    p.lastTime = e.time.slice(0, 10);
  }
  for (const p of groups.values()) {
    p.average = p.quantity > 0 ? p.cost / p.quantity : 0;
    const price = p.price ?? p.lastPrice;
    if (price !== undefined && !p.incomplete) {
      p.marketValue = p.quantity * price;
      p.unrealized = p.marketValue - p.cost;
    }
  }
  return [...groups.values()].sort(
    (a, b) => a.symbol.localeCompare(b.symbol) || a.currency.localeCompare(b.currency),
  );
}

/** Export a round-trippable CSV, escaping fields and spreadsheet formula prefixes. */
export function exportInvestmentCsv(entries: InvestmentEntry[]): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return `"${(typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`;
  };
  return (
    "\uFEFF" +
    [
      "Symbol,Side,Qty,Fill Price,Commission,Closing Time,Currency,Note,ID",
      ...entries.map((e) =>
        [
          e.symbol,
          e.side,
          e.quantity,
          e.price,
          e.commission,
          e.time.replace("T", " "),
          e.currency,
          e.note,
          e.id,
        ]
          .map(cell)
          .join(","),
      ),
    ].join("\r\n")
  );
}

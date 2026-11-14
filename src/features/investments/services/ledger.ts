import { parseCsvRows, validIsoDate } from "@/features/finance/services/csv";
import type { InvestmentAsset, InvestmentEntry, InvestmentLedger, RealizedTrade } from "../types";
import { isReferenceFx, isManualFx } from "./fx-quote";
import { isPortfolioReference } from "./portfolio-reference";

export const SIDES = {
  Buy: "ซื้อ",
  Sell: "ขาย",
  Opening: "หุ้นยกมา (ไม่หักเงินสด)",
  Dividend: "ปันผล / ปรับปันผล",
  Deposit: "ฝากเงิน",
  Withdrawal: "ถอนเงิน",
};
export const EMPTY_LEDGER: InvestmentLedger = {
  entries: [],
  assets: [],
  costMethod: "fifo",
  positionMode: "long-only",
};
const currencies = /^[A-Z]{3}$/;
const symbols = /^[A-Z0-9$][A-Z0-9:._$\/-]{0,79}$/;
const finite = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e12;

/** Opening stock balances must precede the instrument's first actual trade. */
function validOpeningOrder(entries: InvestmentEntry[]): boolean {
  const first = new Map<string, string>();
  for (const e of entries)
    if (e.side === "Buy" || e.side === "Sell") {
      const key = assetKey(e);
      if (!first.has(key) || e.time < first.get(key)!) first.set(key, e.time);
    }
  return entries.every(
    (e) => e.side !== "Opening" || !first.has(assetKey(e)) || e.time < first.get(assetKey(e))!,
  );
}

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
  const trade = e.side === "Buy" || e.side === "Sell" || e.side === "Opening";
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
    (e.cashFlow === undefined ||
      ((e.side === "Deposit" || e.side === "Withdrawal") &&
        (e.cashFlow === "external" || e.cashFlow === "fx"))) &&
    (e.side === "Deposit" || e.side === "Withdrawal" ? e.symbol === "$CASH" : e.symbol !== "$CASH")
  );
}

/** Older finance backups may omit this optional feature entirely. */
export function isInvestmentLedger(value: unknown): value is InvestmentLedger {
  if (!value || typeof value !== "object") return false;
  const ledger = value as InvestmentLedger;
  if (!Array.isArray(ledger.entries) || !ledger.entries.every(isInvestmentEntry)) return false;
  return (
    (ledger.displayThb === undefined || typeof ledger.displayThb === "boolean") &&
    (ledger.fxMode === undefined || ledger.fxMode === "auto" || ledger.fxMode === "manual") &&
    (ledger.manualFx === undefined || isManualFx(ledger.manualFx)) &&
    (ledger.portfolioReference === undefined || isPortfolioReference(ledger.portfolioReference)) &&
    (ledger.referenceFx === undefined || isReferenceFx(ledger.referenceFx)) &&
    (ledger.costMethod === undefined ||
      ledger.costMethod === "average" ||
      ledger.costMethod === "fifo") &&
    (ledger.dimeBankDescriptions === undefined ||
      (Array.isArray(ledger.dimeBankDescriptions) &&
        ledger.dimeBankDescriptions.every(
          (s) => typeof s === "string" && s.trim().length > 0 && s.length <= 2000,
        ))) &&
    (ledger.fundingLinks === undefined ||
      (Array.isArray(ledger.fundingLinks) &&
        ledger.fundingLinks.every(
          (l) =>
            l &&
            typeof l.bankTransactionId === "string" &&
            !!l.bankTransactionId &&
            typeof l.entryId === "string" &&
            ledger.entries?.some(
              (e) =>
                e.id === l.entryId &&
                e.cashFlow !== "fx" &&
                (e.side === "Deposit" || e.side === "Withdrawal"),
            ),
        ) &&
        new Set(ledger.fundingLinks.map((l) => l.bankTransactionId)).size ===
          ledger.fundingLinks.length &&
        new Set(ledger.fundingLinks.map((l) => l.entryId)).size === ledger.fundingLinks.length)) &&
    (ledger.positionMode === undefined ||
      ledger.positionMode === "signed" ||
      ledger.positionMode === "long-only") &&
    (ledger.openingCash === undefined ||
      (!!ledger.openingCash &&
        typeof ledger.openingCash === "object" &&
        !Array.isArray(ledger.openingCash) &&
        Object.entries(ledger.openingCash).every(
          ([currency, amount]) => currencies.test(currency) && finite(amount),
        ))) &&
    Array.isArray(ledger.entries) &&
    ledger.entries.every(isInvestmentEntry) &&
    validOpeningOrder(ledger.entries) &&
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
        (a.reviewRequired === undefined || typeof a.reviewRequired === "boolean") &&
        (a.reviewReason === undefined ||
          (typeof a.reviewReason === "string" && a.reviewReason.length <= 2000)) &&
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
export function parseInvestmentCsv(text: string, defaultCurrency = "USD") {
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
      price: numeric(get("fill price"), side !== "Buy" && side !== "Sell" && side !== "Opening"),
      commission: numeric(get("commission"), true),
      time: get("closing time")
        .replace(" ", "T")
        .replace(/^(\d{4}-\d{2}-\d{2})$/, "$1T00:00:00"),
      currency: (rawCurrency || defaultCurrency).toUpperCase(),
      note: get("note"),
      ...(get("cash flow") ? { cashFlow: get("cash flow") as InvestmentEntry["cashFlow"] } : {}),
    };
    if (cells.length !== headers.length || !isInvestmentEntry(entry)) {
      errors.push(`แถว ${i + 2}: ตรวจ Symbol, Side, Qty, ราคา, สกุลเงิน และวันที่`);
      return;
    }
    if (!rawCurrency) assumedCurrency++;
    entry.sourceKey = get("source key") || entryKey(entry);
    entries.push(entry);
  });
  // Ascending file dates; reverse equal timestamps because Watchlist exports newest first.
  if (!headers.includes("id")) entries.reverse();
  entries.sort((a, b) => a.time.localeCompare(b.time));
  if (!validOpeningOrder(entries))
    errors.push("ยอดหุ้นยกมาต้องลงวันที่ก่อนรายการซื้อขายแรกของหุ้นนั้น");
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
  realizedTrades: RealizedTrade[];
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
  unknownCostProceeds: number;
  missingQuantity: number;
  unresolvedSales: InvestmentEntry[];
  shortEntries: InvestmentEntry[];
  entries: InvestmentEntry[];
  valuationSource?: "recorded" | "last-trade" | "none";
}

/** Weighted-average long/short accounting; optional long-only mode isolates unknown-basis cycles. */
export function positions(ledger: InvestmentLedger): Position[] {
  const groups = new Map<string, Position>();
  const closingById = new Map<string, RealizedTrade>();
  function record(
    p: Position,
    e: InvestmentEntry,
    quantity: number,
    positionSide: "long" | "short",
    netProceeds: number,
    costBasis: number | undefined,
    profit: number | undefined,
    closingFee: number,
  ) {
    const row: RealizedTrade = {
      entryId: e.id,
      symbol: e.symbol,
      currency: e.currency,
      time: e.time,
      quantity,
      price: e.price,
      positionSide,
      netProceeds,
      costBasis,
      profit,
      closingFee,
      reviewRequired: profit === undefined,
    };
    p.realizedTrades.push(row);
    closingById.set(e.id, row);
  }
  const lots = new Map<string, { quantity: number; unitCost: number }[]>();
  const fifo = ledger.costMethod === "fifo";
  const ensure = (a: InvestmentAsset) => {
    const key = assetKey(a);
    if (!groups.has(key))
      groups.set(key, {
        ...a,
        quantity: 0,
        cost: 0,
        average: 0,
        realized: 0,
        realizedTrades: [],
        dividends: 0,
        incomplete: false,
        unknownCostProceeds: 0,
        missingQuantity: 0,
        unresolvedSales: [],
        shortEntries: [],
        entries: [],
      });
    return groups.get(key)!;
  };
  ledger.assets.forEach(ensure);
  const cycles = new Map<
    string,
    { settled: number; profit: number; proceeds: number; sales: InvestmentEntry[] }
  >();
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
    const key = assetKey(e);
    if (!lots.has(key)) lots.set(key, []);
    const inventory = lots.get(key)!;
    /** Fee-inclusive cost of the earliest signed lots, without rounding shares. */
    function consume(quantity: number) {
      let left = quantity,
        basis = 0;
      while (left > 0 && inventory.length) {
        const lot = inventory[0],
          count = Math.min(left, lot.quantity);
        basis += count * lot.unitCost;
        left -= count;
        lot.quantity -= count;
        if (lot.quantity <= tolerance) inventory.shift();
      }
      return basis;
    }
    if (!cycles.has(key)) cycles.set(key, { settled: 0, profit: 0, proceeds: 0, sales: [] });
    const cycle = cycles.get(key)!;
    const tolerance = Number.EPSILON * 64 * Math.max(Math.abs(p.quantity), Math.abs(e.quantity));
    if (ledger.positionMode !== "long-only" && (e.side === "Buy" || e.side === "Sell")) {
      const sign = e.side === "Buy" ? 1 : -1;
      let remaining = e.quantity;
      if (p.quantity * sign < 0) {
        const closed = Math.min(Math.abs(p.quantity), remaining),
          avg = fifo ? consume(closed) / closed : p.cost / p.quantity;
        const fee = e.commission * (closed / e.quantity);
        const profit = closed * (e.price - avg) * Math.sign(p.quantity) - fee;
        p.realized += profit;
        if (p.quantity > 0)
          record(p, e, closed, "long", closed * e.price - fee, closed * avg, profit, fee);
        else record(p, e, closed, "short", closed * avg, closed * e.price + fee, profit, fee);
        const oldSign = Math.sign(p.quantity);
        p.quantity += sign * closed;
        p.cost -= oldSign * closed * avg;
        remaining -= closed;
        if (Math.abs(p.quantity) <= tolerance) {
          p.quantity = 0;
          p.cost = 0;
        }
        if (remaining <= tolerance) remaining = 0;
      }
      if (remaining > 0) {
        const fee = e.commission * (remaining / e.quantity);
        p.quantity += sign * remaining;
        p.cost += sign * remaining * e.price + fee;
        if (fifo)
          inventory.push({ quantity: remaining, unitCost: e.price + (sign * fee) / remaining });
        if (sign < 0) p.shortEntries.push(e);
      }
    } else if (e.side === "Buy" || e.side === "Opening") {
      p.quantity += e.quantity;
      p.cost += e.quantity * e.price + e.commission;
      if (fifo)
        inventory.push({ quantity: e.quantity, unitCost: e.price + e.commission / e.quantity });
    } else if (e.side === "Sell") {
      const avg = p.quantity > 0 ? p.cost / p.quantity : 0;
      const proceeds = e.quantity * e.price - e.commission;
      if (e.quantity > p.quantity + tolerance) {
        // An unknown basis invalidates this inventory cycle, never subsequent funded cycles.
        p.incomplete = true;
        p.missingQuantity += e.quantity - p.quantity;
        p.unknownCostProceeds += cycle.proceeds + proceeds;
        p.unresolvedSales.push(...cycle.sales, e);
        for (const sale of cycle.sales) {
          const row = closingById.get(sale.id);
          if (row) {
            row.costBasis = undefined;
            row.profit = undefined;
            row.reviewRequired = true;
          }
        }
        record(p, e, e.quantity, "long", proceeds, undefined, undefined, e.commission);
        p.quantity = 0;
        p.cost = 0;
        inventory.length = 0;
        cycle.profit = 0;
        cycle.proceeds = 0;
        cycle.sales = [];
      } else {
        const sold = Math.min(e.quantity, p.quantity);
        p.quantity -= sold;
        const basis = fifo ? consume(sold) : sold * avg;
        p.cost -= basis;
        cycle.profit += proceeds - basis;
        record(p, e, sold, "long", proceeds, basis, proceeds - basis, e.commission);
        cycle.proceeds += proceeds;
        cycle.sales.push(e);
        if (p.quantity <= tolerance) {
          cycle.settled += cycle.profit;
          cycle.profit = 0;
          cycle.proceeds = 0;
          cycle.sales = [];
        }
      }
      p.realized = cycle.settled + cycle.profit;
    }
    if (Math.abs(p.quantity) <= tolerance) {
      p.quantity = 0;
      p.cost = 0;
    }
    p.lastPrice = e.price;
    p.lastTime = e.time.slice(0, 10);
  }
  for (const p of groups.values()) {
    p.average = p.quantity !== 0 ? p.cost / p.quantity : 0;
    const price = p.price ?? p.lastPrice;
    p.valuationSource =
      p.quantity === 0
        ? "none"
        : p.price !== undefined
          ? "recorded"
          : p.lastPrice !== undefined
            ? "last-trade"
            : "none";
    if (price !== undefined) {
      p.marketValue = p.quantity * price;
      p.unrealized = p.marketValue - p.cost;
    } else if (p.quantity === 0) {
      p.marketValue = 0;
      p.unrealized = 0;
    }
  }
  return [...groups.values()].sort(
    (a, b) => a.symbol.localeCompare(b.symbol) || a.currency.localeCompare(b.currency),
  );
}

/** Reconcile cash, securities, deposits and returns in one explicitly selected currency. */
export function portfolioSummary(ledger: InvestmentLedger, currency: string) {
  const holdings = positions(ledger).filter((p) => p.currency === currency);
  let cash = ledger.openingCash?.[currency] ?? 0,
    capital = cash,
    minCash = cash;
  const entries = ledger.entries
    .filter((e) => e.currency === currency)
    .sort((a, b) => a.time.localeCompare(b.time));
  for (const e of entries) {
    if (e.side === "Buy") cash -= e.quantity * e.price + e.commission;
    if (e.side === "Sell") cash += e.quantity * e.price - e.commission;
    if (e.side === "Dividend") cash += e.quantity - e.commission;
    if (e.side === "Deposit") {
      cash += e.quantity - e.commission;
      capital += e.quantity;
    }
    if (e.side === "Withdrawal") {
      cash -= e.quantity + e.commission;
      capital -= e.quantity;
    }
    if (e.side === "Opening") capital += e.quantity * e.price + e.commission;
    minCash = Math.min(minCash, cash);
  }
  const securities = holdings.reduce((s, p) => s + (p.marketValue ?? 0), 0),
    cost = holdings.reduce((s, p) => s + p.cost, 0);
  const realized = holdings.reduce((s, p) => s + p.realized, 0),
    unrealized = holdings.reduce((s, p) => s + (p.unrealized ?? 0), 0),
    dividends = holdings.reduce((s, p) => s + p.dividends, 0);
  const unknownCostProceeds = holdings.reduce((s, p) => s + p.unknownCostProceeds, 0);
  const unpriced = holdings.some((p) => Math.abs(p.quantity) > 1e-8 && p.marketValue === undefined);
  const cashFees = entries
    .filter((e) => e.side === "Deposit" || e.side === "Withdrawal")
    .reduce((s, e) => s + e.commission, 0);
  const estimated = holdings.some((p) => p.quantity !== 0 && p.valuationSource === "last-trade");
  const hasShortHistory = holdings.some((p) => p.shortEntries.length > 0);
  const reviewRequired = holdings.some((p) => p.reviewRequired);
  return {
    cash,
    securities,
    value: cash + securities,
    cost,
    capital,
    realized,
    unrealized,
    dividends,
    cashFees,
    estimated,
    hasShortHistory,
    reviewRequired,
    realizedIncludingIncome: realized + dividends - cashFees,
    profit: realized + unrealized + dividends - cashFees,
    unknownCostProceeds,
    minCash,
    unpriced,
    partial: holdings.some((p) => p.incomplete) || unpriced || reviewRequired,
    returnFromFlows: cash + securities - capital,
  };
}

/** Event-date history uses only prices known by that date, never today's price in the past. */
export function portfolioTimeline(ledger: InvestmentLedger, currency: string) {
  const entries = ledger.entries.filter((e) => e.currency === currency);
  const days = [
    ...new Set([
      ...entries.map((e) => e.time.slice(0, 10)),
      ...ledger.assets
        .filter((a) => a.currency === currency && a.priceDate)
        .map((a) => a.priceDate!),
    ]),
  ].sort();
  return days.map((day) => {
    const assets = ledger.assets.map((a) =>
      a.priceDate && a.priceDate <= day ? a : { ...a, price: undefined, priceDate: undefined },
    );
    return {
      day,
      ...portfolioSummary(
        { ...ledger, entries: entries.filter((e) => e.time.slice(0, 10) <= day), assets },
        currency,
      ),
    };
  });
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
      "Symbol,Side,Qty,Fill Price,Commission,Closing Time,Currency,Note,ID,Source Key,Cash Flow",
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
          e.sourceKey || entryKey(e),
          e.cashFlow || "",
        ]
          .map(cell)
          .join(","),
      ),
    ].join("\r\n")
  );
}

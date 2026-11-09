import assert from "node:assert/strict";
import test from "node:test";
import {
  parseInvestmentCsv,
  mergeInvestmentEntries,
  positions,
  exportInvestmentCsv,
  isInvestmentLedger,
  entryKey,
} from "@/features/investments/services/ledger";
import { isFinanceState } from "../services/repository";
import { createEmptyState } from "../data/demo";
import type { InvestmentEntry } from "@/features/investments/types";

const header = "Symbol,Side,Qty,Fill Price,Commission,Closing Time";
const parse = (rows: string[]) => parseInvestmentCsv([header, ...rows].join("\n"), "USD");

test("MONETA CSV preserves equal-timestamp execution order on round-trip", () => {
  const entries = parse([
    "X,Sell,1,30,0,2026-01-01 00:00:00",
    "X,Buy,2,10,0,2026-01-01 00:00:00",
  ]).entries;
  const restored = parseInvestmentCsv(exportInvestmentCsv(entries), "USD").entries;
  assert.deepEqual(
    restored.map((e) => e.side),
    entries.map((e) => e.side),
  );
  assert.equal(positions({ entries: restored, assets: [] })[0].incomplete, false);
  assert.equal(positions({ entries: restored, assets: [] })[0].realized, 20);
});

test("Watchlist shares, cash and signed dividend amounts retain their separate meanings", () => {
  const result = parse([
    "NASDAQ:ABC,Buy,2.5,100,1,2026-01-01 00:00:00",
    "$CASH,Deposit,500,,,2026-01-01 00:00:00",
    "NASDAQ:ABC,Dividend,-0.0013939999693319998,,,2026-01-02 00:00:00",
  ]);
  assert.equal(result.errors.length, 0);
  assert.equal(result.assumedCurrency, 3);
  const stock = positions({ entries: result.entries, assets: [] })[0];
  assert.equal(stock.quantity, 2.5);
  assert.equal(stock.cost, 251);
  assert.equal(stock.dividends, -0.0013939999693319998);
  assert.equal(stock.entries.length, 2);
});
test("weighted average includes purchase and sale fees without rounding fractional shares", () => {
  const result = parse([
    "X,Buy,2,10,1,2026-01-01 00:00:00",
    "X,Buy,2,20,1,2026-01-02 00:00:00",
    "X,Sell,1.25,30,2,2026-01-03 00:00:00",
  ]);
  const p = positions({ entries: result.entries, assets: [] })[0];
  assert.equal(p.quantity, 2.75);
  assert.equal(p.average, 15.5);
  assert.equal(p.cost, 42.625);
  assert.equal(p.realized, 16.125);
  assert.equal(p.marketValue, 82.5);
  assert.equal(p.unrealized, 39.875);
});
test("an incomplete opening inventory has no fabricated portfolio valuation", () => {
  const result = parse([
    "X,Sell,10,200,0,2026-01-01 00:00:00",
    "X,Buy,12,100,0,2026-01-02 00:00:00",
  ]);
  const p = positions({ entries: result.entries, assets: [] })[0];
  assert.equal(p.incomplete, true);
  assert.equal(p.marketValue, undefined);
  assert.equal(p.unrealized, undefined);
});
test("duplicate import counts occurrences, and the original key survives an edited fill", () => {
  const row = "X,Buy,0.1,25,0,2026-01-01 00:00:00";
  const first = parse([row, row]).entries;
  assert.equal(mergeInvestmentEntries([], first).added.length, 2);
  const second = parse([row, row, row]).entries;
  const merged = mergeInvestmentEntries(first, second);
  assert.equal(merged.duplicates, 2);
  assert.equal(merged.added.length, 1);
  const edited = { ...first[0], quantity: 0.5 };
  assert.equal(mergeInvestmentEntries([edited], parse([row]).entries).duplicates, 1);
});
test("invalid dates, blank quantities, invalid cash symbols and missing trade prices are blocked", () => {
  const result = parse([
    "X,Buy,1,,0,2026-01-01 00:00:00",
    "X,Buy,1,2,0,2026-02-30 00:00:00",
    "X,Buy,,2,0,2026-01-01 00:00:00",
    "X,Deposit,2,,,2026-01-01 00:00:00",
    "X,Sell,1,2,0,2026-01-01 24:00:00",
  ]);
  assert.equal(result.errors.length, 5);
  assert.equal(result.entries.length, 0);
});
test("CSV export round-trips IDs, signed dividend precision, commas and multiline notes", () => {
  const entries = parse([
    "X,Buy,0.0000005,2,0,2026-01-01 00:00:00",
    "X,Dividend,-0.0001,,,2026-01-02 00:00:00",
  ]).entries;
  entries[0].note = 'line 1, "quoted"\nline 2';
  const restored = parseInvestmentCsv(exportInvestmentCsv(entries), "THB");
  assert.equal(restored.errors.length, 0);
  assert.equal(restored.assumedCurrency, 0);
  assert.deepEqual(new Set(restored.entries.map(entryKey)), new Set(entries.map(entryKey)));
  assert.equal(restored.entries.find((e) => e.id === entries[0].id)?.note, entries[0].note);
  assert.equal(mergeInvestmentEntries(entries, restored.entries).duplicates, 2);
  assert.equal(positions({ entries, assets: [] })[0].quantity, 0.0000005);
});
test("currencies and exchanges stay separate and manual prices override only their asset", () => {
  const e = parse(["NASDAQ:X,Buy,1,20,0,2026-01-01 00:00:00"]).entries[0];
  const entries: InvestmentEntry[] = [
    e,
    { ...e, id: "other-currency", currency: "THB" },
    { ...e, id: "other-exchange", symbol: "NYSE:X" },
  ];
  const rows = positions({
    entries,
    assets: [
      {
        symbol: e.symbol,
        currency: "USD",
        name: "Company X",
        note: "research",
        price: 30,
        priceDate: "2026-01-02",
      },
    ],
  });
  assert.equal(rows.length, 3);
  assert.equal(rows.find((p) => p.name === "Company X")?.marketValue, 30);
  assert.equal(rows.find((p) => p.currency === "THB")?.marketValue, 20);
});
test("new and legacy backups validate, with corrupt ledger records rejected", () => {
  const state = createEmptyState();
  assert.equal(isFinanceState(state), true);
  const ledger = { entries: parse(["X,Buy,2,10,0,2026-01-01 00:00:00"]).entries, assets: [] };
  state.investmentLedger = ledger;
  assert.equal(isFinanceState(state), true);
  assert.equal(
    isInvestmentLedger({ ...ledger, entries: [...ledger.entries, ...ledger.entries] }),
    false,
  );
  assert.equal(
    isFinanceState({
      ...state,
      investmentLedger: { ...ledger, entries: [{ ...ledger.entries[0], quantity: Infinity }] },
    }),
    false,
  );
  assert.equal(
    isInvestmentLedger({
      entries: [],
      assets: [{ symbol: "X", currency: "USD", name: "", note: "", price: 10 }],
    }),
    false,
  );
});

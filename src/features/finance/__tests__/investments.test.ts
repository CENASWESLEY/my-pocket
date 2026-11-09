import assert from "node:assert/strict";
import test from "node:test";
import {
  parseInvestmentCsv,
  mergeInvestmentEntries,
  positions,
  exportInvestmentCsv,
  isInvestmentLedger,
  entryKey,
  portfolioSummary,
  portfolioTimeline,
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
test("long-only mode excludes unknown-cost cycles and recovers later known inventory", () => {
  const result = parse([
    "X,Sell,10,200,0,2026-01-01 00:00:00",
    "X,Buy,12,100,0,2026-01-02 00:00:00",
  ]);
  const p = positions({ entries: result.entries, assets: [], positionMode: "long-only" })[0];
  assert.equal(p.incomplete, true);
  assert.equal(p.marketValue, 1200);
  assert.equal(p.unrealized, 0);
  assert.equal(p.realized, 0);
  assert.equal(p.unknownCostProceeds, 2000);
});

test("short sales, covers and a crossing buy retain fees and reconcile cash plus securities", () => {
  const entries = parse([
    "X,Sell,3,20,3,2026-01-01 00:00:00",
    "X,Buy,1,15,1,2026-01-02 00:00:00",
    "X,Buy,3,10,3,2026-01-03 00:00:00",
  ]).entries;
  const partial = portfolioSummary(
    { entries: entries.filter((e) => e.time < "2026-01-03"), assets: [] },
    "USD",
  );
  assert.equal(partial.realized, 3);
  assert.equal(partial.unrealized, 8);
  assert.equal(partial.cash, 41);
  assert.equal(partial.securities, -30);
  assert.equal(partial.profit, 11);
  const ledger = { entries, assets: [] },
    p = positions(ledger)[0],
    s = portfolioSummary(ledger, "USD");
  assert.equal(p.quantity, 1);
  assert.equal(p.cost, 11);
  assert.equal(p.realized, 19);
  assert.equal(p.shortEntries.length, 1);
  assert.equal(s.profit, 18);
  assert.equal(s.value, 18);
  assert.equal(s.returnFromFlows, s.profit);
});
test("a sell can close a long and open a short with commissions split between both sides", () => {
  const entries = parse([
    "X,Buy,2,10,2,2026-01-01 00:00:00",
    "X,Sell,3,20,3,2026-01-02 00:00:00",
    "X,Buy,1,15,1,2026-01-03 00:00:00",
  ]).entries;
  const p = positions({ entries, assets: [] })[0];
  assert.equal(p.quantity, 0);
  assert.equal(p.cost, 0);
  assert.equal(p.realized, 19);
});

test("small fractional shares are retained and round trips do not leave floating-point ghost positions", () => {
  const tiny = parse(["X,Buy,0.0000000001,100,0,2026-01-01 00:00:00"]).entries;
  const p = positions({ entries: tiny, assets: [] })[0];
  assert.equal(p.quantity, 1e-10);
  assert.equal(p.average, 100);
  const closed = parse([
    "X,Buy,0.1,100,0,2026-01-01 00:00:00",
    "X,Buy,0.2,100,0,2026-01-02 00:00:00",
    "X,Sell,0.3,110,0,2026-01-03 00:00:00",
  ]).entries;
  assert.equal(positions({ entries: closed, assets: [] })[0].quantity, 0);
});

test("mixed long/short sequences reconcile total P&L with cash plus marked positions less contributed capital", () => {
  const rows = ["$CASH,Deposit,10000,,1,2025-12-31 00:00:00"];
  for (let i = 0; i < 90; i++) {
    const day = new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10);
    rows.push(
      `${i % 2 ? "X" : "Y"},${i % 3 ? "Buy" : "Sell"},${((i % 7) + 1) / 10},${20 + ((i * 13) % 51)},0.03,${day} 00:00:00`,
    );
  }
  const entries = parse(rows).entries,
    s = portfolioSummary({ entries, assets: [] }, "USD");
  assert.ok(Math.abs(s.value - s.capital - s.profit) < 1e-7);
});

test("initial cash changes portfolio value and contributed capital equally without changing profit", () => {
  const entries = parse([
    "X,Buy,2,10,0,2026-01-02 00:00:00",
    "X,Sell,2,15,0,2026-01-03 00:00:00",
  ]).entries;
  const empty = portfolioSummary({ entries, assets: [] }, "USD"),
    funded = portfolioSummary({ entries, assets: [], openingCash: { USD: 1000 } }, "USD");
  assert.equal(funded.profit, empty.profit);
  assert.equal(funded.value, 1010);
  assert.equal(funded.capital, 1000);
  assert.equal(funded.returnFromFlows, funded.profit);
  assert.equal(isInvestmentLedger({ entries, assets: [], openingCash: { USD: "1000" } }), false);
  assert.equal(isInvestmentLedger({ entries, assets: [], openingCash: { INVALID: 1000 } }), false);
  assert.equal(isInvestmentLedger({ entries, assets: [], positionMode: "wrong" }), false);
  assert.ok(
    parse(["X,Buy,2,10,0,2026-01-01 00:00:00", "X,Opening,1,10,0,2026-01-02 00:00:00"]).errors
      .length,
  );
});
test("deposits and withdrawals affect capital, dividends and fees affect profit, not each other", () => {
  const entries = parse([
    "$CASH,Deposit,1000,,2,2026-01-01 00:00:00",
    "X,Buy,2,100,2,2026-01-02 00:00:00",
    "X,Sell,2,120,2,2026-01-03 00:00:00",
    "X,Dividend,-1,,0,2026-01-04 00:00:00",
    "$CASH,Withdrawal,100,,1,2026-01-05 00:00:00",
  ]).entries;
  const s = portfolioSummary({ entries, assets: [] }, "USD");
  assert.equal(s.capital, 900);
  assert.equal(s.realized, 36);
  assert.equal(s.dividends, -1);
  assert.equal(s.profit, 32);
  assert.equal(s.value, 932);
  assert.equal(s.returnFromFlows, s.profit);
  assert.equal(portfolioSummary({ entries, assets: [] }, "THB").value, 0);
});
test("opening shares establish non-cash capital and historical charts do not use future manual prices", () => {
  const entries = parse([
    "X,Opening,2,100,0,2026-01-01 00:00:00",
    "X,Sell,1,120,0,2026-01-02 00:00:00",
  ]).entries;
  assert.equal(entries.length, 2);
  const ledger = {
    entries,
    assets: [
      { symbol: "X", currency: "USD", name: "X", note: "", price: 150, priceDate: "2026-01-03" },
    ],
  };
  const history = portfolioTimeline(ledger, "USD");
  assert.equal(history[0].cash, 0);
  assert.equal(history[0].securities, 200);
  assert.equal(history[1].securities, 120);
  assert.equal(history[2].securities, 150);
  const s = portfolioSummary(ledger, "USD");
  assert.equal(s.capital, 200);
  assert.equal(s.realized, 20);
  assert.equal(s.unrealized, 50);
  assert.equal(s.value, 270);
  assert.equal(s.profit, 70);
  const back = parseInvestmentCsv(exportInvestmentCsv(entries), "USD");
  assert.equal(back.errors.length, 0);
  assert.ok(back.entries.some((e) => e.side === "Opening"));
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

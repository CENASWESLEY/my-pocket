import assert from "node:assert/strict";
import test from "node:test";
import {
  parseInvestmentCsv,
  positions,
  portfolioSummary,
  isInvestmentLedger,
  mergeInvestmentEntries,
} from "@/features/investments/services/ledger";
import {
  parseBrokerCashCsv,
  brokerBankTransfers,
  classifyBrokerTransfers,
  brokerCashImportPlan,
} from "@/features/investments/services/broker";
import { createEmptyState } from "../data/demo";
const parse = (rows: string[]) =>
  parseInvestmentCsv(
    ["Symbol,Side,Qty,Fill Price,Commission,Closing Time", ...rows].join("\n"),
    "USD",
  ).entries;

test("FIFO closes the earliest fee-inclusive lots and preserves total equity under either cost method", () => {
  const entries = parse([
    "$CASH,Deposit,200,,0,2026-01-01",
    "X,Buy,2,10,2,2026-01-02",
    "X,Buy,2,20,2,2026-01-03",
    "X,Sell,3,30,3,2026-01-04",
  ]);
  const ledger = { entries, assets: [], costMethod: "fifo" as const };
  const p = positions(ledger)[0];
  assert.equal(p.quantity, 1);
  assert.equal(p.cost, 21);
  assert.equal(p.realized, 44);
  const fifo = portfolioSummary(ledger, "USD"),
    avg = portfolioSummary({ ...ledger, costMethod: "average" }, "USD");
  assert.equal(fifo.value, avg.value);
  assert.equal(fifo.profit, avg.profit);
  assert.equal(fifo.profit, fifo.value - fifo.capital);
  assert.equal(isInvestmentLedger(ledger), true);
  assert.equal(isInvestmentLedger({ ...ledger, costMethod: "invalid" }), false);
});

test("last execution is an estimate, negative inventory and negative historical cash are explicit warnings", () => {
  const entries = parse(["X,Sell,2,20,0,2026-01-01", "X,Buy,3,15,0,2026-01-02"]);
  const s = portfolioSummary({ entries, assets: [] }, "USD");
  assert.equal(s.estimated, true);
  assert.equal(s.hasShortHistory, true);
  const p = positions({ entries, assets: [] })[0];
  assert.equal(p.valuationSource, "last-trade");
  const priced = portfolioSummary(
    {
      entries,
      assets: [
        { symbol: "X", currency: "USD", name: "X", note: "", price: 17, priceDate: "2026-01-03" },
      ],
    },
    "USD",
  );
  assert.equal(priced.estimated, false);
  const unfunded = portfolioSummary(
    { entries: parse(["X,Buy,1,10,0,2026-01-01"]), assets: [] },
    "USD",
  );
  assert.equal(unfunded.minCash, -10);
});

test("broker cash import retains FX currencies, fees and references and reimport never duplicates funding", () => {
  const csv =
    "Date,Type,Currency,Amount,Fee,Counter Currency,Counter Amount,Reference\n2026-01-01,Deposit,THB,4000,0,,,bank-1\n2026-01-02,FX,THB,3500,5,USD,100,fx-1\n2026-01-03,Withdrawal,USD,10,1,,,bank-2";
  const result = parseBrokerCashCsv(csv, "cash.csv");
  assert.deepEqual(result.errors, []);
  assert.equal(result.entries.length, 4);
  const ledger = { entries: result.entries, assets: [] };
  const thb = portfolioSummary(ledger, "THB"),
    usd = portfolioSummary(ledger, "USD");
  assert.equal(thb.cash, 495);
  assert.equal(thb.profit, -5);
  assert.equal(usd.cash, 89);
  assert.equal(usd.profit, -1);
  assert.equal(
    mergeInvestmentEntries(result.entries, parseBrokerCashCsv(csv, "renamed.csv").entries).added
      .length,
    0,
  );
  const importedTradeCash = parse(["$CASH,Deposit,100,,0,2026-01-02"]);
  assert.equal(brokerCashImportPlan(importedTradeCash, result.entries).duplicates, 1);
  const intraday = parse(["$CASH,Deposit,100,,0,2026-01-02 13:30:00"]);
  assert.equal(brokerCashImportPlan(intraday, result.entries).possibleDuplicates.length, 1);
  assert.ok(result.entries.every((e) => e.note.includes("cash.csv")));
  assert.ok(
    parseBrokerCashCsv(csv.replace("USD,100,fx-1", "THB,100,fx-1"), "bad.csv").errors.length,
  );
});

test("FIFO short lots and covers reconcile fees, and legacy ledger settings remain valid", () => {
  const entries = parse([
    "X,Sell,2,30,2,2026-01-01",
    "X,Sell,2,40,2,2026-01-02",
    "X,Buy,3,20,3,2026-01-03",
  ]);
  const ledger = { entries, assets: [], costMethod: "fifo" as const };
  const p = positions(ledger)[0];
  assert.equal(p.quantity, -1);
  assert.equal(p.cost, -39);
  assert.ok(Math.abs(p.realized - 34) < 1e-8);
  const s = portfolioSummary(ledger, "USD");
  assert.ok(Math.abs(s.profit - (s.value - s.capital)) < 1e-8);
  assert.equal(isInvestmentLedger({ entries, assets: [] }), true);
  assert.equal(
    isInvestmentLedger({
      ...ledger,
      entries: [null],
      fundingLinks: [{ bankTransactionId: "a", entryId: "b" }],
    }),
    false,
  );
  assert.equal(
    isInvestmentLedger({
      ...ledger,
      fundingLinks: [{ bankTransactionId: "a", entryId: entries[0].id }],
    }),
    false,
  );
});

test("only confirmed beneficiary descriptions become owned transfers; projections do not create deposits", () => {
  const state = createEmptyState();
  state.transactions = [
    {
      id: "bank",
      date: "2026-01-01",
      description: "Transfer KKP x1234 My account",
      amount: 350000,
      kind: "expense",
      categoryId: "shopping",
      note: "",
      reviewed: true,
      accountId: "scb-main",
      source: "scb",
      direction: "out",
    },
  ];
  state.investmentLedger = {
    entries: [],
    assets: [],
    dimeBankDescriptions: [state.transactions[0].description],
  };
  const next = classifyBrokerTransfers(state);
  assert.equal(next.transactions[0].kind, "transfer");
  assert.equal(brokerBankTransfers(next.transactions, next.investmentLedger)[0].direction, "in");
  assert.equal(next.investmentLedger?.entries.length, 0);
  assert.equal(next.transactions.length, 1);
  assert.equal(classifyBrokerTransfers(next), next);
  assert.equal(
    classifyBrokerTransfers({ ...state, investmentLedger: { entries: [], assets: [] } })
      .transactions[0].kind,
    "expense",
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  parseInvestmentCsv,
  portfolioSummary,
  positions,
} from "@/features/investments/services/ledger";
import { realizedTradeHistory, saleTurnover } from "@/features/investments/services/realized";
const parse = (rows: string[]) =>
  parseInvestmentCsv(
    ["Symbol,Side,Qty,Fill Price,Commission,Closing Time", ...rows].join("\n"),
    "USD",
  ).entries;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test("reinvesting the same capital produces cumulative sale turnover without inventing new funding or profit", () => {
  const ledger = {
    entries: parse([
      "$CASH,Deposit,100,,0,2025-01-01",
      "X,Buy,1,100,0,2025-01-02",
      "X,Sell,1,110,0,2025-01-03",
      "X,Buy,1,110,0,2026-01-02",
      "X,Sell,1,120,0,2026-01-03",
    ]),
    assets: [],
  };
  const before = JSON.stringify(ledger),
    sales = saleTurnover(ledger, "USD"),
    s = portfolioSummary(ledger, "USD");
  assert.equal(sales.rows.length, 2);
  near(sales.net, 230);
  near(s.capital, 100);
  near(s.realized, 20);
  near(s.cash, 120);
  near(saleTurnover(ledger, "USD", "2026").net, 120);
  assert.equal(JSON.stringify(ledger), before);
});

test("sale provenance counts each actual Sell once, retains fees and legitimate identical fills, and excludes short-cover buys", () => {
  const ledger = {
    entries: parse([
      "X,Sell,1,20,1,2026-01-01",
      "X,Sell,1,20,1,2026-01-01",
      "X,Buy,2,18,1,2026-01-02",
      "Y,Sell,1,40,2,2026-01-03",
    ]),
    assets: [],
  };
  const sales = saleTurnover(ledger, "USD", "2026", "X");
  assert.equal(sales.rows.length, 2);
  near(sales.gross, 40);
  near(sales.fees, 2);
  near(sales.net, 38);
  assert.ok(sales.rows.every((e) => e.side === "Sell"));
  assert.equal(saleTurnover(ledger, "THB").rows.length, 0);
  assert.equal(saleTurnover(ledger, "USD", "2025").net, 0);
});
test("a fully sold stock retains sale proceeds, matched purchase cost and profit independently of its zero market value", () => {
  const ledger = {
    entries: parse(["X,Buy,2.5,80,1,2026-01-01", "X,Sell,2.5,100,2,2026-01-02"]),
    assets: [],
    costMethod: "fifo" as const,
  };
  const p = positions(ledger)[0],
    rows = realizedTradeHistory(ledger);
  assert.equal(p.quantity, 0);
  assert.equal(p.marketValue, 0);
  assert.equal(rows.length, 1);
  near(rows[0].netProceeds, 248);
  near(rows[0].costBasis!, 201);
  near(rows[0].profit!, 47);
  near(rows[0].profit!, portfolioSummary(ledger, "USD").realized);
  const changed = {
    ...ledger,
    assets: [
      { symbol: "X", currency: "USD", name: "X", note: "", price: 999, priceDate: "2026-02-01" },
    ],
  };
  near(realizedTradeHistory(changed)[0].profit!, 47);
});
test("partial sales use only the disposed lots, retain fees and never classify returned principal as profit", () => {
  const entries = parse([
    "X,Buy,2,10,2,2026-01-01",
    "X,Buy,2,20,2,2026-01-02",
    "X,Sell,3,30,3,2026-01-03",
  ]);
  const fifo = { entries, assets: [], costMethod: "fifo" as const };
  const avg = { ...fifo, costMethod: "average" as const };
  const f = realizedTradeHistory(fifo)[0],
    a = realizedTradeHistory(avg)[0];
  near(f.netProceeds, 87);
  near(f.costBasis!, 43);
  near(f.profit!, 44);
  near(a.netProceeds, 87);
  near(a.costBasis!, 48);
  near(a.profit!, 39);
  assert.equal(f.quantity, 3);
  assert.equal(positions(fifo)[0].quantity, 1);
});
test("unresolved long-only cycles remain visibly pending and subsequent funded cycles reconcile to the ledger", () => {
  const ledger = {
    entries: parse([
      "X,Buy,1,10,0,2026-01-01",
      "X,Sell,0.5,20,0,2026-01-02",
      "X,Sell,1,20,0,2026-01-03",
      "X,Buy,2,10,0,2026-01-04",
      "X,Sell,2,15,0,2026-01-05",
    ]),
    assets: [],
    positionMode: "long-only" as const,
  };
  const rows = realizedTradeHistory(ledger);
  assert.equal(rows.filter((r) => r.profit === undefined).length, 2);
  near(
    rows.reduce((s, r) => s + (r.profit ?? 0), 0),
    portfolioSummary(ledger, "USD").realized,
  );
  near(rows.find((r) => r.time.startsWith("2026-01-05"))!.profit!, 10);
});
test("short covers and crossing fills allocate closing fees without duplicating realized profit or cash movements", () => {
  const entries = parse([
    "X,Sell,3,20,3,2026-01-01",
    "X,Buy,1,15,1,2026-01-02",
    "X,Buy,3,10,3,2026-01-03",
    "X,Sell,1,12,1,2026-01-04",
  ]);
  const ledger = { entries, assets: [], costMethod: "fifo" as const };
  const rows = realizedTradeHistory(ledger);
  assert.equal(rows.length, 3);
  assert.equal(rows.filter((r) => r.positionSide === "short").length, 2);
  near(
    rows.reduce((s, r) => s + (r.profit ?? 0), 0),
    portfolioSummary(ledger, "USD").realized,
  );
  assert.equal(ledger.entries.length, 4);
});

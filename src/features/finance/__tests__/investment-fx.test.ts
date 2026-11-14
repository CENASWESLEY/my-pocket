import assert from "node:assert/strict";
import test from "node:test";
import { displayFx, dualCurrency, relabelLedgerCurrency } from "@/features/investments/services/fx";
import { isReferenceFx, isManualFx, manualFxQuote } from "@/features/investments/services/fx-quote";
import {
  parseInvestmentCsv,
  mergeInvestmentEntries,
  portfolioSummary,
  isInvestmentLedger,
} from "@/features/investments/services/ledger";
const quote = {
  usdThb: 35,
  date: "2026-01-01",
  fetchedAt: "2026-01-02T00:00:00Z",
  source: "ECB via Frankfurter" as const,
};

test("manual THB reference is explicit, reversible and never changes USD accounting or overwrites the automatic cache", () => {
  const l = {
    entries: parseInvestmentCsv(
      "Symbol,Side,Qty,Fill Price,Commission,Closing Time\nX,Buy,1,10,0,2026-01-01\nX,Sell,1,12,0,2026-01-02",
    ).entries,
    assets: [],
    referenceFx: quote,
  };
  const manualFx = manualFxQuote(33, "2026-01-03", "2026-01-03T00:00:00Z");
  const manual = { ...l, manualFx, fxMode: "manual" as const, displayThb: true };
  assert.ok(isManualFx(manualFx));
  assert.ok(isInvestmentLedger(JSON.parse(JSON.stringify(manual))));
  assert.equal(displayFx(manual), manualFx);
  assert.equal(displayFx({ ...manual, fxMode: "auto" }), quote);
  assert.equal(displayFx({ ...l, fxMode: "manual" }), undefined);
  assert.equal(dualCurrency(2, "USD", displayFx(manual))?.thb, 66);
  assert.deepEqual(portfolioSummary(manual, "USD"), portfolioSummary(l, "USD"));
  assert.deepEqual(manual.referenceFx, quote);
});

test("invalid manual rates, dates and display settings are rejected before replacing a backup", () => {
  for (const value of [0, -1, NaN, Infinity, 1e6])
    assert.throws(() => manualFxQuote(value, "2026-01-01"));
  assert.throws(() => manualFxQuote(33, "2026-02-30"));
  const l = { entries: [], assets: [] };
  assert.equal(isInvestmentLedger({ ...l, displayThb: "true" }), false);
  assert.equal(isInvestmentLedger({ ...l, fxMode: "live" }), false);
  assert.equal(
    isInvestmentLedger({ ...l, manualFx: { ...quote, source: "Manual", usdThb: 0 } }),
    false,
  );
});
test("uncertain units or fees make the portfolio provisional without inventing a sale or changing raw records", () => {
  const entries = parseInvestmentCsv(
    "Symbol,Side,Qty,Fill Price,Commission,Closing Time\nX,Buy,0.2,10,0,2026-01-01",
    "USD",
  ).entries;
  const clean = { entries, assets: [] };
  const ledger = {
    ...clean,
    assets: [
      {
        symbol: "X",
        currency: "USD",
        name: "X",
        note: "",
        reviewRequired: true,
        reviewReason: "Units and fees need checking",
      },
    ],
  };
  assert.equal(isInvestmentLedger(ledger), true);
  const before = portfolioSummary(clean, "USD"),
    after = portfolioSummary(ledger, "USD");
  assert.equal(after.reviewRequired, true);
  assert.equal(after.partial, true);
  assert.equal(after.cash, before.cash);
  assert.equal(after.value, before.value);
  assert.deepEqual(ledger.entries, entries);
  assert.equal(ledger.entries.length, 1);
  assert.equal(ledger.entries[0].side, "Buy");
  assert.equal(ledger.entries[0].quantity, 0.2);
  assert.equal(isInvestmentLedger(JSON.parse(JSON.stringify(ledger))), true);
  assert.equal(
    isInvestmentLedger({ ...ledger, assets: [{ ...ledger.assets[0], reviewRequired: "true" }] }),
    false,
  );
  assert.equal(
    portfolioSummary({ ...ledger, assets: [{ ...ledger.assets[0], reviewRequired: false }] }, "USD")
      .reviewRequired,
    false,
  );
});
test("dual-currency reporting uses one dated reference rate without changing native profit or inventing missing rates", () => {
  assert.deepEqual(dualCurrency(-12.5, "USD", quote), { thb: -437.5, usd: -12.5 });
  assert.deepEqual(dualCurrency(350, "THB", quote), { thb: 350, usd: 10 });
  assert.deepEqual(dualCurrency(350, "THB"), { thb: 350, usd: undefined });
  assert.deepEqual(dualCurrency(10, "USD"), { thb: undefined, usd: 10 });
  assert.equal(dualCurrency(10, "EUR", quote), null);
  assert.ok(isReferenceFx(quote));
  assert.equal(isReferenceFx({ ...quote, usdThb: 0 }), false);
  assert.equal(isReferenceFx({ ...quote, date: "2026-02-30" }), false);
});
test("currency label correction preserves executions, notes, funding links and reimport deduplication", () => {
  const csv =
    "Symbol,Side,Qty,Fill Price,Commission,Closing Time\n$CASH,Deposit,100,,0,2026-01-01\nX,Buy,2,10,1,2026-01-02\nX,Sell,1,20,1,2026-01-03";
  const entries = parseInvestmentCsv(csv, "THB").entries;
  entries[0].note = "Original note";
  const before = {
    entries,
    assets: [],
    openingCash: { THB: 5 },
    referenceFx: quote,
    fundingLinks: [{ bankTransactionId: "bank", entryId: entries[0].id }],
  };
  const after = relabelLedgerCurrency(before, "THB", "USD");
  assert.equal(isInvestmentLedger(after), true);
  assert.equal(portfolioSummary(before, "THB").profit, portfolioSummary(after, "USD").profit);
  assert.equal(portfolioSummary(after, "USD").value, portfolioSummary(before, "THB").value);
  assert.deepEqual(
    after.entries.map((e) => e.id),
    entries.map((e) => e.id),
  );
  assert.equal(after.entries[0].note, "Original note");
  assert.deepEqual(after.fundingLinks, before.fundingLinks);
  assert.equal(after.openingCash?.USD, 5);
  assert.equal(after.openingCash?.THB, undefined);
  assert.equal(
    mergeInvestmentEntries(after.entries, parseInvestmentCsv(csv, "USD").entries).added.length,
    0,
  );
  assert.equal(before.entries[0].currency, "THB");
  assert.throws(() =>
    relabelLedgerCurrency({ ...before, openingCash: { THB: 5, USD: 100 } }, "THB", "USD"),
  );
});

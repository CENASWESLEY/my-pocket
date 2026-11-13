import assert from "node:assert/strict";
import test from "node:test";
import { dualCurrency, relabelLedgerCurrency } from "@/features/investments/services/fx";
import { isReferenceFx } from "@/features/investments/services/fx-quote";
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

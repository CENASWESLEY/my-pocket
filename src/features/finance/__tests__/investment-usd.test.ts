import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DualAmount, InvestmentCurrency } from "@/features/investments/components/dual-amount";
import {
  parseInvestmentCsv,
  mergeInvestmentEntries,
  isInvestmentLedger,
} from "@/features/investments/services/ledger";
import {
  normalizeLegacyUsdLedger,
  usdPortfolioReport,
} from "@/features/investments/services/usd-report";
import type { InvestmentLedger, PortfolioReference } from "@/features/investments/types";

const csv =
  "Symbol,Side,Qty,Fill Price,Commission,Closing Time\n$CASH,Deposit,1000,,0,2026-01-01\nTEST,Buy,2,80,2,2026-01-02\nTEST,Sell,2,100,1,2026-01-03\nTEST,Dividend,3,,0,2026-01-04";
const ledger = (): InvestmentLedger => ({
  entries: parseInvestmentCsv(csv).entries,
  assets: [],
  costMethod: "fifo",
  positionMode: "long-only",
});

test("investment amounts show native USD first and do not silently turn it into baht", () => {
  const html = renderToStaticMarkup(
    createElement(InvestmentCurrency, {
      quote: {
        usdThb: 35,
        date: "2026-01-01",
        fetchedAt: "2026-01-02T00:00:00Z",
        source: "ECB via Frankfurter",
      },
      children: createElement(DualAmount, { value: 125, currency: "USD" }),
    }),
  );
  assert.ok(html.includes("125.00"));
  assert.ok(!html.includes("4,375"), "THB conversion must be opt-in, not the main amount");
  assert.ok(html.includes("USD"), "the base unit must be explicit");
});

test("THB is optional and appears below USD without converting the source number", () => {
  const html = renderToStaticMarkup(
    createElement(InvestmentCurrency, {
      showThb: true,
      quote: {
        usdThb: 35,
        date: "2026-01-01",
        fetchedAt: "2026-01-02T00:00:00Z",
        source: "ECB via Frankfurter",
      },
      children: createElement(DualAmount, { value: 125, currency: "USD" }),
    }),
  );
  assert.ok(html.indexOf("125.00") < html.indexOf("4,375.00"));
});

test("legacy CSV label migration is idempotent and preserves fills, review notes and reimport identity", () => {
  const before: InvestmentLedger = {
    entries: parseInvestmentCsv(csv, "THB").entries,
    assets: [
      {
        symbol: "TEST",
        name: "Review",
        currency: "THB",
        note: "Keep",
        reviewRequired: true,
        reviewReason: "Units",
      },
    ],
  };
  const after = normalizeLegacyUsdLedger(before);
  assert.equal(isInvestmentLedger(after), true);
  assert.ok(after.entries.every((e) => e.currency === "USD"));
  assert.deepEqual(
    after.entries.map(({ currency, sourceKey, ...e }) => e),
    before.entries.map(({ currency, sourceKey, ...e }) => e),
  );
  assert.equal(after.assets[0].reviewReason, "Units");
  assert.equal(after.assets[0].reviewRequired, true);
  assert.equal(before.entries[0].currency, "THB");
  assert.equal(normalizeLegacyUsdLedger(after), after);
  assert.equal(
    mergeInvestmentEntries(after.entries, parseInvestmentCsv(csv).entries).added.length,
    0,
  );
});

test("migration never combines mixed ledgers, relabels genuine bank/FX cash or assumes manual THB is USD", () => {
  const entries = parseInvestmentCsv(csv, "THB").entries;
  const cases: InvestmentLedger[] = [
    { entries: [...entries, { ...entries[0], id: "usd", currency: "USD" }], assets: [] },
    { entries: entries.map((e) => ({ ...e, cashFlow: "external" })), assets: [] },
    { entries: entries.map((e) => ({ ...e, cashFlow: "fx" })), assets: [] },
    { entries: entries.map((e) => ({ ...e, sourceKey: undefined })), assets: [] },
    { entries, assets: [], openingCash: { THB: 100 } },
  ];
  for (const original of cases) assert.equal(normalizeLegacyUsdLedger(original), original);
});

test("closed holdings retain realized proceeds less fee-inclusive cost; dividends are added exactly once", () => {
  const r = usdPortfolioReport(ledger());
  assert.equal(r.stats.realized, 37); // 200 - 1 - (160 + 2)
  assert.equal(r.stats.securities, 0);
  assert.equal(r.stats.unrealized, 0);
  assert.equal(r.stats.cash, 1040);
  assert.equal(r.computed.realized, 40);
  assert.equal(r.computed.profit, 40);
  assert.equal(r.markedValue, 1040);
  assert.equal(r.valuationEstimated, false);
});

test("last execution is only an estimate; dated marks are required for marked value and unrealized profit", () => {
  const l = ledger();
  l.entries = l.entries.filter((e) => e.side !== "Sell");
  const unmarked = usdPortfolioReport(l);
  assert.equal(unmarked.valuationEstimated, true);
  assert.equal(unmarked.markedUnrealized, undefined);
  assert.equal(unmarked.markedValue, undefined);
  assert.equal(unmarked.missingPrices.length, 1);
  l.assets = [
    { symbol: "TEST", currency: "USD", name: "Test", note: "", price: 90, priceDate: "2026-01-05" },
  ];
  const marked = usdPortfolioReport(l);
  assert.equal(marked.markedUnrealized, 18);
  assert.equal(marked.valuationEstimated, false);
  l.assets[0].reviewRequired = true;
  assert.equal(usdPortfolioReport(l).markedValue, undefined);
});

test("observed snapshots and display FX cannot mutate USD journal totals, and backup validation rejects invalid snapshots", () => {
  const l = ledger(),
    before = usdPortfolioReport(l);
  const reference: PortfolioReference = {
    currency: "USD",
    capturedDate: "2026-01-05",
    source: "Test platform",
    cash: 1030,
    securities: 0,
    realized: 30,
    unrealized: 0,
    dividends: 3,
    note: "Observed",
  };
  const compared = {
    ...l,
    portfolioReference: reference,
    referenceFx: {
      usdThb: 36,
      date: "2026-01-05",
      fetchedAt: "2026-01-06T00:00:00Z",
      source: "ECB via Frankfurter" as const,
    },
  };
  const after = usdPortfolioReport(compared);
  assert.deepEqual(after.stats, before.stats);
  assert.deepEqual(after.computed, before.computed);
  assert.equal(after.differences?.cash, 10);
  assert.equal(after.differences?.profit, 10);
  assert.deepEqual(compared.entries, l.entries);
  assert.equal(isInvestmentLedger(JSON.parse(JSON.stringify(compared))), true);
  assert.equal(
    isInvestmentLedger({ ...compared, portfolioReference: { ...reference, currency: "THB" } }),
    false,
  );
  assert.equal(
    isInvestmentLedger({ ...compared, portfolioReference: { ...reference, cash: NaN } }),
    false,
  );
  assert.equal(
    isInvestmentLedger({
      ...compared,
      portfolioReference: { ...reference, capturedDate: "2026-02-30" },
    }),
    false,
  );
});

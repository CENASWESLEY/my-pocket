import assert from "node:assert/strict";
import test from "node:test";
import {
  applyScbCategories,
  parseScbPages,
  suggestScbCategory,
} from "@/features/import/services/scb";
import { monthlyHistory, summarize } from "../services/calculations";
import { createEmptyState } from "../data/demo";
import type { Transaction } from "../types";

test("bill-payment amount rules use exact satang thresholds and leave incoming/transfers alone", () => {
  assert.equal(suggestScbCategory("จ่ายบิล ร้านค้า", "", false, 9999).categoryId, "food");
  for (const amount of [10000, 100000])
    assert.equal(suggestScbCategory("จ่ายบิล ร้านค้า", "", false, amount).kind, "unclassified");
  assert.equal(suggestScbCategory("BILL PAYMENT STORE", "", false, 100001).categoryId, "shopping");
  assert.equal(suggestScbCategory("จ่ายบิล STORE", "", true, 100001).kind, "unclassified");
  assert.equal(suggestScbCategory("โอนเงิน", "", false, 100001).kind, "unclassified");
  assert.equal(suggestScbCategory("จ่ายบิล SUN VENDING", "", false, 10000).categoryId, "food");
});

function fixture(): Transaction {
  return {
    id: "scb-fixture",
    date: "2026-01-01",
    description: "จ่ายบิล STORE",
    note: "",
    amount: 4900,
    kind: "unclassified",
    categoryId: "uncategorized",
    reviewed: false,
    source: "scb",
    direction: "out",
    accountId: "scb-main",
  };
}
test("automatic recategorization is idempotent and preserves amounts, notes, evidence and manual choices", () => {
  const state = createEmptyState();
  const raw = fixture();
  state.transactions = [
    raw,
    { ...raw, id: "reviewed", reviewed: true, categoryId: "bills" },
    { ...raw, id: "edited", updatedAt: "2026-01-02", categoryId: "health" },
    { ...raw, id: "manual", source: "manual" },
  ];
  const before = summarize(state.transactions),
    next = applyScbCategories(state);
  assert.equal(next.transactions[0].categoryId, "food");
  assert.equal(state.transactions[0].categoryId, "uncategorized");
  assert.equal(next.transactions[1], state.transactions[1]);
  assert.equal(next.transactions[2], state.transactions[2]);
  assert.equal(next.transactions[3], state.transactions[3]);
  assert.equal(summarize(next.transactions).bankOut, before.bankOut);
  assert.equal(summarize(next.transactions).netCashflow, before.netCashflow);
  assert.equal(next.transactions[0].amount, raw.amount);
  assert.equal(next.transactions[0].note, raw.note);
  assert.equal(applyScbCategories(next), next);
  state.rules = [{ description: raw.description, categoryId: "health", kind: "expense" }];
  assert.equal(applyScbCategories(state).transactions[0].categoryId, "health");
});
test("PDF continuation lines retain the full imported description and multiline note", () => {
  const page =
    "01/01/2026 - 31/01/2026\nBALANCE BROUGHT FORWARD) 1,000.00\n01/01/26 12:00 X1 ENET 200.00 1,200.00 DESC : PAY 000000 EXAMPLE TECHNOLOGY (THAIL\nAND) LIMITED\nNOTE : first note\ncontinued note\nTOTAL AMOUNTS (Debit) 0.00\nTOTAL AMOUNTS (Credit) 200.00\nTOTAL ITEMS 0 1";
  const result = parseScbPages([page], "fictional.pdf", "f".repeat(64));
  assert.equal(
    result.transactions[0].description,
    "PAY 000000 EXAMPLE TECHNOLOGY (THAIL AND) LIMITED",
  );
  assert.equal(result.transactions[0].original?.description, result.transactions[0].description);
  assert.equal(result.transactions[0].note, "first note continued note");
  assert.equal(result.transactions[0].categoryId, "salary");
});
test("monthly history spans all years, includes gaps and reflects bank transfers as cash flow", () => {
  const rows = [
    { ...fixture(), date: "2025-11-01", kind: "transfer" as const, amount: 10000 },
    { ...fixture(), id: "in", date: "2026-02-01", direction: "in" as const, amount: 20000 },
  ];
  const history = monthlyHistory(rows);
  assert.deepEqual(
    history.map((m) => m.month),
    ["2025-11", "2025-12", "2026-01", "2026-02"],
  );
  assert.equal(history[0].bankOut, 10000);
  assert.equal(history[0].expenses, 0);
  assert.equal(history[1].hasData, false);
  assert.equal(history.at(-1)?.bankIn, 20000);
  assert.deepEqual(monthlyHistory([]), []);
  assert.equal(monthlyHistory(rows, ["2025-01-01", "2026-12-31"]).length, 24);
  assert.equal(monthlyHistory([], ["2026-01-01", "2026-12-31"]).length, 12);
});

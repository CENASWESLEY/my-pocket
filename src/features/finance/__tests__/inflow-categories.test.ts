import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import { categoryCatalog, saveCategory } from "../services/categories";
import { inflowBreakdown, externalCashflow } from "../services/calculations";
import { setUiLanguage } from "@/lib/i18n";
import type { Category, Transaction } from "../types";

const donation: Category = {
  id: "custom-donation",
  label: "โดเนท",
  labelEn: "Donations",
  kind: "income",
  color: "#aa80ee",
  icon: "heart",
};
const receipt: Transaction = {
  id: "receipt",
  date: "2026-09-29",
  description: "Test incoming transfer",
  amount: 1000,
  kind: "income",
  categoryId: donation.id,
  note: "",
  reviewed: true,
  accountId: "scb-main",
  source: "manual",
  direction: "in",
};

test("donation receipts form their own category group, disjoint from other inflows and reconciling exactly once", () => {
  const catalog = categoryCatalog(saveCategory(createEmptyState(), donation));
  const rows = [
    receipt,
    { ...receipt, id: "second", amount: 2000 },
    { ...receipt, id: "other", categoryId: "other-income", amount: 8000 },
    { ...receipt, id: "loan", categoryId: "loans", kind: "unclassified" as const, amount: 5000 },
    { ...receipt, id: "owned", kind: "transfer" as const, amount: 100000 },
    { ...receipt, id: "debit", direction: "out" as const, amount: 500 },
  ];
  const before = structuredClone(rows);
  const result = inflowBreakdown(rows, catalog);
  assert.ok(
    Array.isArray(result.groups),
    "Analytics must expose distinct groups from the shared category catalog",
  );
  assert.deepEqual(result.groups.find((g) => g.id === donation.id)?.records, [rows[0], rows[1]]);
  assert.equal(result.groups.find((g) => g.id === donation.id)?.total, 3000);
  assert.deepEqual(result.groups.find((g) => g.id === "other-income")?.records, [rows[2]]);
  assert.deepEqual(result.groups.find((g) => g.id === "loans")?.records, [rows[3]]);
  assert.equal(
    result.groups.reduce((sum, g) => sum + g.total, 0),
    externalCashflow(rows).externalIn,
  );
  assert.equal(new Set(result.groups.flatMap((g) => g.records.map((t) => t.id))).size, 4);
  assert.deepEqual(rows, before);
});

test("inflow group metadata follows shared settings and language, and a month with no receipts has no stale groups", () => {
  let state = saveCategory(createEmptyState(), donation);
  state = saveCategory(state, {
    ...donation,
    label: "กำลังใจจากผู้ชม",
    labelEn: "Audience support",
    color: "#ee8ca3",
  });
  try {
    setUiLanguage("th");
    const group = inflowBreakdown([receipt], categoryCatalog(state)).groups[0];
    assert.equal(group.id, donation.id);
    assert.equal(group.label, "กำลังใจจากผู้ชม");
    assert.equal(group.color, "#ee8ca3");
    setUiLanguage("en");
    assert.equal(
      inflowBreakdown([receipt], categoryCatalog(state)).groups[0].label,
      "Audience support",
    );
    assert.deepEqual(inflowBreakdown([], categoryCatalog(state)).groups, []);
  } finally {
    setUiLanguage("th");
  }
});

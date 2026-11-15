import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import { DEFAULT_CATEGORIES, getCategory } from "../config";
import {
  categoryCatalog,
  categoryLabel,
  isCategoryCatalog,
  saveCategory,
} from "../services/categories";
import { isFinanceState } from "../services/repository";
import { canCategorizeTogether, categorizeTransactions } from "../services/bulk-category";
import { categoryTotals, externalCashflow } from "../services/calculations";
import { exportCsv, importCsv } from "../services/csv";
import { applyScbCategories } from "@/features/import/services/scb";
import { setUiLanguage } from "@/lib/i18n";
import type { Category, Transaction } from "../types";

const category: Category = {
  id: "custom-hobby",
  label: "อุปกรณ์งานอดิเรก",
  labelEn: "Hobby supplies",
  kind: "expense",
  icon: "shopping",
  color: "#50bcd3",
};
const transaction: Transaction = {
  id: "qa",
  date: "2026-11-15",
  description: "Test purchase",
  amount: 12500,
  kind: "unclassified",
  categoryId: "uncategorized",
  note: "Original note",
  reviewed: false,
  accountId: "scb-main",
  source: "scb",
  direction: "out",
};

test("legacy backups still open; custom categories, rules and transaction references survive JSON backup", () => {
  const legacy = createEmptyState();
  assert.equal(isFinanceState(legacy), true);
  assert.deepEqual(categoryCatalog(legacy), DEFAULT_CATEGORIES);
  const next = saveCategory(
    {
      ...legacy,
      transactions: [{ ...transaction, categoryId: category.id }],
      rules: [{ description: transaction.description, categoryId: category.id, kind: "expense" }],
    },
    category,
  );
  const restored = JSON.parse(JSON.stringify(next));
  assert.equal(isFinanceState(restored), true);
  assert.deepEqual(getCategory(category.id, categoryCatalog(restored)), category);
  assert.equal(restored.transactions[0].categoryId, category.id);
  assert.equal(restored.rules[0].categoryId, category.id);
  assert.equal(legacy.categories, undefined);
});

test("one category edit updates historic totals and lookups without changing money, source evidence or IDs", () => {
  const base = saveCategory(
    {
      ...createEmptyState(),
      transactions: [{ ...transaction, kind: "expense", categoryId: category.id }],
    },
    category,
  );
  const edited = saveCategory(base, {
    ...category,
    label: "งานสร้างสรรค์",
    color: "#ee8ca3",
    icon: "sparkles",
  });
  const catalog = categoryCatalog(edited);
  assert.equal(edited.transactions, base.transactions);
  assert.equal(edited.rules, base.rules);
  assert.deepEqual(externalCashflow(edited.transactions), externalCashflow(base.transactions));
  const total = categoryTotals(edited.transactions, catalog)[0];
  assert.equal(total.id, category.id);
  assert.equal(total.label, "งานสร้างสรรค์");
  assert.equal(total.color, "#ee8ca3");
  assert.equal(total.amount, 12500);
  assert.equal(getCategory(category.id, categoryCatalog(base)).label, category.label);
  const builtin = getCategory("food");
  const renamed = saveCategory(base, { ...builtin, label: "มื้ออาหาร", color: "#39b79c" });
  assert.equal(getCategory("food", categoryCatalog(renamed)).label, "มื้ออาหาร");
  assert.equal(getCategory("food").label, "อาหารและเครื่องดื่ม");
});

test("bulk categorization uses custom accounting meaning and prevents opposite bank directions", () => {
  const catalog = categoryCatalog(saveCategory(createEmptyState(), category));
  const incoming = { ...transaction, id: "credit", direction: "in" as const };
  assert.equal(canCategorizeTogether([transaction], category.id, catalog), true);
  assert.equal(canCategorizeTogether([incoming], category.id, catalog), false);
  const next = categorizeTransactions(
    [transaction],
    [transaction.id],
    category.id,
    undefined,
    catalog,
  );
  assert.equal(next[0].kind, "expense");
  assert.equal(next[0].categoryId, category.id);
  assert.equal(next[0].amount, transaction.amount);
  assert.equal(next[0].note, transaction.note);
  assert.deepEqual(externalCashflow(next), externalCashflow([transaction]));
  assert.throws(() =>
    categorizeTransactions([incoming], [incoming.id], category.id, undefined, catalog),
  );
});

test("CSV and remembered SCB rules retain a custom category rather than replacing it with an uncategorized default", () => {
  const state = saveCategory(createEmptyState(), category);
  const catalog = categoryCatalog(state);
  const record = { ...transaction, kind: "expense" as const, categoryId: category.id };
  const result = importCsv(exportCsv([record]), [], [], catalog);
  assert.equal(result.errors.length, 0);
  assert.equal(result.transactions[0].categoryId, category.id);
  const classified = applyScbCategories({
    ...state,
    transactions: [transaction],
    rules: [{ description: transaction.description, kind: "expense", categoryId: category.id }],
  });
  assert.equal(classified.transactions[0].categoryId, category.id);
  assert.equal(classified.transactions[0].kind, "expense");
  assert.equal(isFinanceState(classified), true);
});

test("backup validation rejects corrupted category definitions and dangling custom references before replacement", () => {
  const state = saveCategory(createEmptyState(), category);
  for (const invalid of [
    { ...category, color: "red" },
    { ...category, icon: "unknown" },
    { ...category, label: "" },
    { ...category, kind: "invalid" },
  ]) {
    assert.equal(isFinanceState({ ...state, categories: [invalid] }), false);
  }
  assert.equal(isCategoryCatalog([category, { ...category }]), false);
  assert.throws(() => saveCategory(state, { ...category, id: "custom-another" }));
  assert.equal(
    saveCategory(state, { ...category, kind: "income" }).categories?.find(
      (c) => c.id === category.id,
    )?.kind,
    "income",
  );
  assert.equal(
    isFinanceState({
      ...createEmptyState(),
      transactions: [{ ...transaction, categoryId: category.id }],
    }),
    false,
  );
  assert.equal(
    isFinanceState({ ...state, categories: [{ ...getCategory("salary"), kind: "invalid" }] }),
    false,
  );
});

test("category names use the shared language choice while preserving user-provided names", () => {
  try {
    setUiLanguage("en");
    assert.equal(categoryLabel(category), "Hobby supplies");
    assert.equal(categoryLabel(getCategory("food")), "Food & drinks");
    setUiLanguage("th");
    assert.equal(categoryLabel(category), category.label);
  } finally {
    setUiLanguage("th");
  }
});

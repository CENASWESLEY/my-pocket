import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import { getCategory } from "../config";
import {
  categoryCatalog,
  saveCategory,
  deleteCategory,
  restoreCategory,
  normalizeCategoryReferences,
  canUseCategoryKind,
} from "../services/categories";
import { cashDelta, summarize } from "../services/calculations";
import { isFinanceState } from "../services/repository";
import { importCsv } from "../services/csv";
import { applyScbCategories } from "@/features/import/services/scb";
import type { Category, FinanceState, Transaction } from "../types";

const category: Category = {
  id: "custom-equipment",
  label: "อุปกรณ์ทดสอบ",
  kind: "expense",
  color: "#50bcd3",
  icon: "wallet",
};
const record: Transaction = {
  id: "a",
  date: "2026-11-15",
  description: "Test",
  amount: 12500,
  categoryId: category.id,
  kind: "expense",
  note: "Keep note",
  reviewed: true,
  source: "manual",
  accountId: "scb-main",
};
function fixture(): FinanceState {
  return saveCategory(
    {
      ...createEmptyState(),
      transactions: [record],
      deletedTransactions: [
        {
          id: "trash",
          deletedAt: "2026-11-15T00:00:00Z",
          transaction: { ...record, id: "archived" },
        },
      ],
      rules: [{ description: record.description, categoryId: category.id, kind: "expense" }],
    },
    category,
  );
}

test("changing category type updates active records, trash and rules atomically while preserving physical cash", () => {
  const before = fixture(),
    next = saveCategory(before, { ...category, kind: "investment" });
  assert.equal(next.transactions[0].kind, "investment");
  assert.equal(next.deletedTransactions![0].transaction.kind, "investment");
  assert.equal(next.rules[0].kind, "investment");
  assert.equal(cashDelta(next.transactions[0]), cashDelta(record));
  assert.equal(next.transactions[0].amount, record.amount);
  assert.equal(next.transactions[0].note, record.note);
  assert.equal(summarize(next.transactions).expenses, 0);
  assert.equal(summarize(next.transactions).investment, 12500);
  assert.equal(isFinanceState(JSON.parse(JSON.stringify(next))), true);
  assert.equal(before.transactions[0], record);
  assert.throws(() => saveCategory(before, { ...category, kind: "income" }), /direction conflict/);
  assert.equal(
    canUseCategoryKind([{ ...record, kind: "transfer", direction: "out" }], "expense"),
    false,
  );
  assert.equal(
    saveCategory(createEmptyState(), {
      ...getCategory("salary"),
      kind: "unclassified",
    }).categories?.find((c) => c.id === "salary")?.kind,
    "unclassified",
  );
});

test("deleting a used category moves every reference, remains absent after reload, and can restore its definition", () => {
  const before = fixture();
  before.allocations[0] = { ...before.allocations[0], categoryIds: [category.id, "shopping"] };
  const next = deleteCategory(before, category.id, "shopping");
  assert.equal(next.transactions[0].categoryId, "shopping");
  assert.equal(next.deletedTransactions![0].transaction.categoryId, "shopping");
  assert.equal(next.rules[0].categoryId, "shopping");
  assert.deepEqual(next.allocations[0].categoryIds, ["shopping"]);
  assert.equal(next.transactions[0].amount, record.amount);
  assert.equal(cashDelta(next.transactions[0]), cashDelta(record));
  const restored = JSON.parse(JSON.stringify(next));
  assert.equal(isFinanceState(restored), true);
  assert.equal(
    categoryCatalog(restored).some((c) => c.id === category.id),
    false,
  );
  const recovered = restoreCategory(restored, category.id);
  assert.deepEqual(
    categoryCatalog(recovered).find((c) => c.id === category.id),
    category,
  );
  assert.equal(recovered.transactions[0].categoryId, "shopping");
  assert.equal(isFinanceState(recovered), true);
  assert.throws(() => deleteCategory(before, category.id, "salary"), /direction conflict/);
  assert.throws(() => deleteCategory(before, "uncategorized", "shopping"));
});

test("deleted built-in categories redirect future SCB suggestions and CSV references without resurrecting", () => {
  let state = deleteCategory(createEmptyState(), "food", "shopping");
  const incoming = {
    ...record,
    id: "new",
    source: "scb" as const,
    categoryId: "uncategorized",
    kind: "unclassified" as const,
    direction: "out" as const,
    reviewed: false,
    description: "จ่ายบิล ร้านอาหาร",
    amount: 5000,
  };
  const classified = applyScbCategories({ ...state, transactions: [incoming] });
  assert.equal(classified.transactions[0].categoryId, "shopping");
  assert.equal(classified.transactions[0].amount, 5000);
  assert.equal(
    categoryCatalog(classified).some((c) => c.id === "food"),
    false,
  );
  const csv = importCsv(
    "date,description,amount,type,category\n2026-11-15,Test,50,expense,food",
    [],
    [],
    categoryCatalog(state),
    state.deletedCategories,
  );
  assert.equal(csv.transactions[0].categoryId, "shopping");
  state = saveCategory(state, category);
  state = deleteCategory(state, "shopping", category.id);
  assert.equal(
    state.deletedCategories!.find((e) => e.category.id === "food")?.replacementId,
    category.id,
  );
  assert.equal(isFinanceState(state), true);
});

test("future suggestions honor an edited category type and stale imports normalize once", () => {
  const base = saveCategory(createEmptyState(), { ...getCategory("food"), kind: "investment" });
  const classified = applyScbCategories({
    ...base,
    transactions: [
      {
        ...record,
        source: "scb",
        categoryId: "uncategorized",
        kind: "unclassified",
        direction: "out",
        reviewed: false,
        description: "จ่ายบิล อาหาร",
        amount: 5000,
      },
    ],
  });
  assert.equal(classified.transactions[0].kind, "investment");
  const deleted = deleteCategory(fixture(), category.id, "shopping");
  const normalized = normalizeCategoryReferences({ ...deleted, transactions: [record] });
  assert.equal(normalized.transactions[0].categoryId, "shopping");
  assert.equal(cashDelta(normalized.transactions[0]), cashDelta(record));
  assert.equal(normalizeCategoryReferences(normalized), normalized);
  const owned = normalizeCategoryReferences({
    ...deleted,
    transactions: [{ ...record, kind: "transfer", direction: "out" }],
  });
  assert.equal(owned.transactions[0].kind, "transfer");
});

test("invalid deletion graphs and duplicated tombstones are rejected before restoring a backup", () => {
  const state = deleteCategory(fixture(), category.id, "shopping");
  assert.equal(
    isFinanceState({
      ...state,
      deletedCategories: [...state.deletedCategories!, ...state.deletedCategories!],
    }),
    false,
  );
  assert.equal(
    isFinanceState({
      ...state,
      deletedCategories: [{ ...state.deletedCategories![0], replacementId: category.id }],
    }),
    false,
  );
  assert.equal(
    isFinanceState({
      ...state,
      deletedCategories: [{ ...state.deletedCategories![0], deletedAt: "bad" }],
    }),
    false,
  );
});

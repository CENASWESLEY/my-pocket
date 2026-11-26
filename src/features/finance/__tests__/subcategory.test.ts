import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import {
  categoryCatalog,
  categoryPath,
  isInCategory,
  migrateCategoryHierarchy,
  saveCategory,
  deleteCategory,
  restoreCategory,
} from "../services/categories";
import { categoryTotals, cashDelta, externalCashflow } from "../services/calculations";
import { isFinanceState } from "../services/repository";
import { categorizeTransactions } from "../services/bulk-category";
import { importCsv, exportCsv } from "../services/csv";
import { applyScbCategories } from "@/features/import/services/scb";
import type { Category, Transaction } from "../types";

const transaction: Transaction = {
  id: "a",
  date: "2026-11-26",
  description: "Test purchase",
  amount: 12500,
  kind: "expense",
  categoryId: "health",
  note: "Keep note",
  reviewed: true,
  source: "scb",
  accountId: "scb-main",
  direction: "out",
  bank: {
    time: "12:18",
    debit: 12500,
    credit: 0,
    balance: 80000,
    code: "TEST",
    channel: "TEST",
    fileName: "synthetic.pdf",
    fileHash: "synthetic",
    page: 1,
    row: 1,
  },
};

test("health migration moves records, trash, rules and allocations once without changing cash or bank evidence", () => {
  const legacy = {
    ...createEmptyState(),
    transactions: [transaction],
    rules: [
      { description: transaction.description, categoryId: "health", kind: "expense" as const },
    ],
    deletedTransactions: [
      {
        id: "trash",
        deletedAt: "2026-11-26T00:00:00Z",
        transaction: { ...transaction, id: "archived" },
      },
    ],
  };
  legacy.allocations[0] = { ...legacy.allocations[0], categoryIds: ["health"] };
  const before = structuredClone(legacy),
    next = migrateCategoryHierarchy(legacy);
  assert.equal(next.transactions[0].categoryId, "shopping-health");
  assert.equal(next.transactions[0].bank, transaction.bank);
  assert.equal(cashDelta(next.transactions[0]), cashDelta(transaction));
  assert.equal(next.deletedTransactions![0].transaction.categoryId, "shopping-health");
  assert.equal(next.rules[0].categoryId, "shopping-health");
  assert.deepEqual(next.allocations[0].categoryIds, ["shopping-health"]);
  assert.deepEqual(legacy, before);
  assert.equal(migrateCategoryHierarchy(next), next);
  assert.equal(isFinanceState(JSON.parse(JSON.stringify(next))), true);
  assert.equal(
    categoryCatalog(next).some((c) => c.id === "health"),
    false,
  );
});

test("the six requested child names are present; unassigned shopping remains on its parent", () => {
  const state = migrateCategoryHierarchy({
      ...createEmptyState(),
      transactions: [{ ...transaction, categoryId: "shopping" }],
    }),
    catalog = categoryCatalog(state);
  assert.deepEqual(
    catalog.filter((c) => c.parentId === "shopping").map((c) => c.label),
    ["อาหาร", "อาหารเสริม", "skincare", "อิเล็กทรอนิกส์", "เสื้อผ้า", "ของใช้สุขภาพ"],
  );
  assert.equal(state.transactions[0].categoryId, "shopping");
  assert.equal(
    categoryPath(
      catalog.find((c) => c.id === "shopping-skincare")!,
      catalog,
    ),
    "ของใช้และช้อปปิ้ง · skincare",
  );
});

test("parent totals count children and unassigned purchases once while child filtering stays exact", () => {
  const catalog = categoryCatalog(migrateCategoryHierarchy(createEmptyState()));
  const rows = [
    { ...transaction, categoryId: "shopping", amount: 1000 },
    { ...transaction, id: "skin", categoryId: "shopping-skincare", amount: 2000 },
    { ...transaction, id: "health", categoryId: "shopping-health", amount: 3000 },
    { ...transaction, id: "food", categoryId: "food", amount: 4000 },
  ];
  const totals = categoryTotals(rows, catalog);
  assert.equal(totals.find((g) => g.id === "shopping")!.amount, 6000);
  assert.equal(
    totals.reduce((sum, g) => sum + g.amount, 0),
    10000,
  );
  assert.equal(rows.filter((t) => isInCategory(t.categoryId, "shopping", catalog)).length, 3);
  assert.deepEqual(
    rows.filter((t) => isInCategory(t.categoryId, "shopping-skincare", catalog)).map((t) => t.id),
    ["skin"],
  );
});

test("custom children inherit type and support bulk categorization, CSV round trips and JSON backups", () => {
  let state = migrateCategoryHierarchy(createEmptyState());
  const category: Category = {
    id: "custom-books",
    parentId: "shopping",
    label: "หนังสือ",
    kind: "income",
    color: "#50bcd3",
    icon: "receipt",
  };
  state = saveCategory(state, category);
  const catalog = categoryCatalog(state);
  assert.equal(catalog.find((c) => c.id === category.id)!.kind, "expense");
  const transactions = categorizeTransactions(
    [{ ...transaction, categoryId: "uncategorized", kind: "unclassified" }],
    [transaction.id],
    category.id,
    undefined,
    catalog,
  );
  assert.equal(isFinanceState(JSON.parse(JSON.stringify({ ...state, transactions }))), true);
  assert.equal(
    importCsv(exportCsv(transactions), [], [], catalog).transactions[0].categoryId,
    category.id,
  );
  assert.deepEqual(externalCashflow(transactions), externalCashflow([transaction]));
});

test("parent type changes propagate to children and rules without flattening their leaf IDs", () => {
  const state = migrateCategoryHierarchy({
      ...createEmptyState(),
      transactions: [{ ...transaction, categoryId: "shopping-skincare" }],
      rules: [
        { description: transaction.description, categoryId: "shopping-skincare", kind: "expense" },
      ],
    }),
    parent = categoryCatalog(state).find((c) => c.id === "shopping")!;
  const next = saveCategory(state, { ...parent, kind: "investment" });
  assert.equal(next.transactions[0].categoryId, "shopping-skincare");
  assert.equal(next.transactions[0].kind, "investment");
  assert.equal(next.rules[0].kind, "investment");
  assert.ok(
    categoryCatalog(next)
      .filter((c) => c.parentId === "shopping")
      .every((c) => c.kind === "investment"),
  );
  assert.equal(isFinanceState(next), true);
});

test("parent deletion and restoration handle children atomically while deleting one child leaves its siblings", () => {
  const state = migrateCategoryHierarchy({
    ...createEmptyState(),
    transactions: [{ ...transaction, categoryId: "shopping-skincare" }],
  });
  const childDeleted = deleteCategory(state, "shopping-skincare", "shopping");
  assert.equal(childDeleted.transactions[0].categoryId, "shopping");
  assert.equal(
    categoryCatalog(childDeleted).some((c) => c.id === "shopping-health"),
    true,
  );
  const deleted = deleteCategory(state, "shopping", "leisure");
  assert.equal(deleted.transactions[0].categoryId, "leisure");
  assert.equal(
    categoryCatalog(deleted).some((c) => c.id === "shopping" || c.parentId === "shopping"),
    false,
  );
  assert.equal(isFinanceState(deleted), true);
  assert.throws(() => restoreCategory(deleted, "shopping-skincare"), /Parent/);
  const restored = restoreCategory(deleted, "shopping");
  assert.equal(categoryCatalog(restored).filter((c) => c.parentId === "shopping").length, 6);
  assert.equal(restored.transactions[0].categoryId, "leisure");
  assert.equal(isFinanceState(restored), true);
});

test("cycles, deeper nesting, duplicate sibling names, orphan links and moving the fallback are rejected", () => {
  const state = migrateCategoryHierarchy(createEmptyState()),
    catalog = categoryCatalog(state),
    skin = catalog.find((c) => c.id === "shopping-skincare")!;
  assert.throws(() => saveCategory(state, { ...skin, parentId: skin.id }));
  assert.throws(() =>
    saveCategory(state, { ...skin, id: "custom-nested", parentId: "shopping-health" }),
  );
  assert.throws(() => saveCategory(state, { ...skin, id: "custom-duplicate" }));
  assert.throws(() =>
    saveCategory(state, {
      ...catalog.find((c) => c.id === "uncategorized")!,
      parentId: "shopping",
    }),
  );
  assert.equal(
    isFinanceState({
      ...state,
      categories: [
        ...state.categories!,
        { ...skin, id: "custom-orphan", parentId: "missing", label: "Orphan" },
      ],
    }),
    false,
  );
  const classified = applyScbCategories({
    ...state,
    transactions: [
      {
        ...transaction,
        categoryId: "uncategorized",
        reviewed: false,
        description: "ร้านยา",
        kind: "unclassified",
      },
    ],
  });
  assert.equal(classified.transactions[0].categoryId, "shopping-health");
});

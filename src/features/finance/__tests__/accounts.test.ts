import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyState } from "../data/demo";
import type { FinancialAccount } from "../types";
import { isFinanceState } from "../services/repository";
import {
  getAccountViews,
  isFinancialAccount,
  maskAccountNumber,
} from "@/features/accounts/services/accounts";
import { parseScbPages } from "@/features/import/services/scb";

/** Build a fictional manual valuation without any real account information. */
function manualAccount(): FinancialAccount {
  return {
    id: "dime-main",
    provider: "dime",
    name: "Dime",
    number: "000-000001-0",
    snapshot: { balance: 300000, asOf: "2026-10-31", estimated: true },
  };
}

test("legacy personal backups expose empty account shells without invented assets", () => {
  const state = createEmptyState();
  delete state.accounts;
  assert.equal(isFinanceState(state), true);
  const views = getAccountViews(state);
  assert.equal(views.length, 4);
  assert.ok(views.every((view) => view.snapshot === null));
});

test("latest reconciled SCB snapshot wins and changes immediately on another import", () => {
  const state = createEmptyState();
  const parsed = parseScbPages(
    [
      "01/10/2026 - 31/10/2026\nBALANCE BROUGHT FORWARD) 1,000.00\n01/10/26 12:00 X2 ENET 100.00 900.00 DESC : Fixture\nNOTE : -\nTOTAL AMOUNTS (Debit) 100.00\nTOTAL AMOUNTS (Credit) 0.00\nTOTAL ITEMS 1 0",
    ],
    "fixture.pdf",
    "b".repeat(64),
  );
  state.statements = [parsed.statement];
  state.transactions = parsed.transactions;
  state.accounts = [
    {
      id: "scb-main",
      provider: "scb",
      name: "SCB",
      number: "",
      snapshot: { balance: 999900, asOf: "2026-11-01", estimated: true },
    },
    manualAccount(),
  ];
  const bank = getAccountViews(state)[0];
  assert.equal(bank.source, "statement");
  assert.equal(bank.snapshot?.balance, 90000);
  state.transactions[0].amount = 123;
  assert.equal(getAccountViews(state)[0].snapshot?.balance, 90000);
  state.statements.unshift({
    ...parsed.statement,
    id: "next",
    periodStart: "2026-11-01",
    periodEnd: "2026-11-30",
    openingBalance: 90000,
    closingBalance: 80000,
  });
  assert.equal(getAccountViews(state)[0].snapshot?.balance, 80000);
  assert.equal(getAccountViews(state)[0].snapshot?.asOf, "2026-11-30");
  assert.equal(getAccountViews(state)[0].statementCount, 2);
});

test("investment account total is independent of holdings and never creates transactions", () => {
  const state = createEmptyState();
  state.accounts = [manualAccount()];
  state.holdings = [
    {
      id: "asset",
      name: "Fixture",
      symbol: "TEST",
      assetClass: "หุ้น",
      cost: 200000,
      value: 250000,
      updatedAt: "2026-10-31",
      color: "#888888",
    },
  ];
  assert.equal(getAccountViews(state)[1].snapshot, null);
  assert.equal(
    state.accounts[0].snapshot?.balance,
    300000,
    "legacy combined Dime balance remains stored, not relabeled as Save",
  );
  assert.equal(state.transactions.length, 0);
  assert.equal(state.openingBalance, 0);
});

test("account restore rejects duplicate identities, mismatched providers, and invalid money", () => {
  const state = createEmptyState(),
    account = manualAccount();
  assert.equal(isFinanceState({ ...state, accounts: [account] }), true);
  assert.equal(isFinanceState({ ...state, accounts: [account, account] }), false);
  assert.equal(isFinancialAccount({ ...account, provider: "scb" }), false);
  for (const balance of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity]) {
    assert.equal(
      isFinancialAccount({ ...account, snapshot: { ...account.snapshot, balance } }),
      false,
    );
  }
  assert.equal(
    isFinancialAccount({ ...account, snapshot: { ...account.snapshot, asOf: "2026-02-30" } }),
    false,
  );
  assert.equal(isFinancialAccount({ ...account, snapshot: null }), false);
});

test("investment breakdown must include both values and reconcile exactly to total", () => {
  const account = manualAccount();
  assert.equal(
    isFinancialAccount({
      ...account,
      snapshot: { ...account.snapshot, cash: 50000, assets: 250000 },
    }),
    true,
  );
  assert.equal(
    isFinancialAccount({ ...account, snapshot: { ...account.snapshot, cash: 50000 } }),
    false,
  );
  assert.equal(
    isFinancialAccount({
      ...account,
      snapshot: { ...account.snapshot, cash: 50000, assets: 250001 },
    }),
    false,
  );
});

test("account numbers stay masked with the global privacy toggle", () => {
  assert.equal(maskAccountNumber("000-123456-7"), "000-••••56-7");
  assert.equal(maskAccountNumber("000-123456-7", true), "•••-••••••-•");
  assert.equal(maskAccountNumber(""), "ยังไม่ได้ระบุเลขบัญชี");
});

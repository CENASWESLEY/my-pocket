import assert from "node:assert/strict";
import test from "node:test";
import {
  parseKkpPages,
  mergeSaveLedger,
  isDimeSaveLedger,
  markScbCounterparts,
  type PdfItem,
} from "@/features/accounts/services/kkp";
import { getAccountViews } from "@/features/accounts/services/accounts";
import { createEmptyState } from "../data/demo";
import { isFinanceState } from "../services/repository";
const item = (str: string, x: number, y: number): PdfItem => ({ str, x, y });
const header = [
  item("Date", 35, 580),
  item("Debit", 185, 580),
  item("Credit", 252, 580),
  item("Outstanding Balance", 305, 580),
];
const row = (
  date: string,
  desc: string,
  debit: string,
  credit: string,
  balance: string,
  y: number,
) => [
  item(date, 35, y),
  item(desc, 85, y),
  ...(debit ? [item(debit, 192, y)] : []),
  ...(credit ? [item(credit, 255, y)] : []),
  item(balance + " DIME", 350, y),
];
const pages = () => [
  [
    item("Period 01/01/2026 - 03/01/2026", 200, 740),
    item("Account No. 0012345678", 200, 720),
    item("Product Name Dime! Save", 200, 700),
    item("Currency THB", 200, 680),
    item("Outstanding Balance 105.00", 200, 660),
    ...header,
    ...row("01/01/2026", "ยอดยกมา", "", "", "100.00", 560),
    ...row("01/01/2026", "รับเงินโอนจากต่าง", "", "20.00", "120.00", 540),
    item("ธนาคาร", 85, 525),
    ...row("02/01/2026", "โอนเงิน", "10.00", "", "110.00", 500),
  ],
  [
    ...header,
    ...row("03/01/2026", "โอนเงินไปต่างธนาคาร", "5.00", "", "105.00", 540),
    item("END OF STATEMENT", 50, 500),
  ],
];
const parse = () => parseKkpPages(pages(), "fictional.pdf", "a".repeat(64));
test("KKP columns, wrapped descriptions and cross-page running balances reconcile to the printed closing balance", () => {
  const p = parse();
  assert.equal(p.records.length, 3);
  assert.equal(p.statement.openingBalance, 10000);
  assert.equal(p.statement.closingBalance, 10500);
  assert.equal(p.statement.credit, 2000);
  assert.equal(p.statement.debit, 1500);
  assert.match(p.records[0].description, /ธนาคาร/);
  const corrupt = pages();
  corrupt[1].find((i) => i.str === "105.00 DIME")!.str = "106.00 DIME";
  assert.throws(() => parseKkpPages(corrupt, "bad.pdf", "b".repeat(64)), /ไม่ตรง/);
  const missing = pages();
  missing[0].find((i) => i.str.includes("Currency THB"))!.str = "Currency USD";
  assert.throws(() => parseKkpPages(missing, "wrong.pdf", "b".repeat(64)));
});
test("same file and overlapping re-export do not duplicate bank movements or stock capital", () => {
  const p = parse(),
    once = mergeSaveLedger(undefined, p);
  assert.equal(mergeSaveLedger(once, p), once);
  const again = parseKkpPages(pages(), "export-again.pdf", "b".repeat(64)),
    twice = mergeSaveLedger(once, again);
  assert.equal(twice.records.length, 3);
  assert.equal(twice.statements.length, 2);
  assert.ok(isDimeSaveLedger(twice));
  const s = createEmptyState();
  s.dimeSave = twice;
  assert.ok(isFinanceState(s));
  assert.equal(s.transactions.length, 0);
  assert.equal(s.investmentLedger, undefined);
  assert.equal(getAccountViews(s)[1].snapshot?.balance, 10500);
  assert.equal(isDimeSaveLedger({ ...once, records: [...once.records, once.records[0]] }), false);
});
test("four dated cards keep THB snapshots separate from USD trades and apply later manual entries once", () => {
  const s = createEmptyState();
  s.accounts = [
    {
      id: "dime-usd",
      provider: "dime",
      purpose: "usd",
      name: "Dime USD",
      number: "",
      snapshot: { balance: 50000, asOf: "2026-01-03", estimated: true },
      entries: [
        {
          id: "adjustment",
          date: "2026-01-03",
          direction: "out",
          amount: 1000,
          note: "THB correction",
        },
      ],
    },
    {
      id: "dime-assets",
      provider: "dime",
      purpose: "assets",
      name: "Dime asset value",
      number: "",
      snapshot: { balance: 60000, asOf: "2026-01-03", estimated: true },
    },
  ];
  s.dimeSave = mergeSaveLedger(undefined, parse());
  assert.ok(isFinanceState(s));
  assert.equal(getAccountViews(s).length, 4);
  assert.equal(getAccountViews(s)[2].snapshot?.balance, 49000);
  assert.equal(getAccountViews(s)[3].snapshot?.balance, 60000);
  assert.equal(s.transactions.length, 0);
  s.accounts[0].snapshot!.balance = 49000;
  s.accounts[0].entries![0].includedInSnapshot = true;
  assert.equal(getAccountViews(s)[2].snapshot?.balance, 49000);
});
test("SCB becomes an owned transfer only with matching beneficiary suffix, opposite movement and amount/date evidence", () => {
  const s = createEmptyState();
  s.dimeSave = mergeSaveLedger(undefined, parse());
  const base = {
    date: "2026-01-01",
    amount: 2000,
    kind: "expense" as const,
    direction: "out" as const,
    categoryId: "shopping",
    note: "keep note",
    reviewed: false,
    accountId: "scb-main",
    source: "manual" as const,
  };
  s.transactions = [
    { ...base, id: "own", description: "โอนไป KKB x5678 บัญชีฉัน" },
    { ...base, id: "other", description: "โอนไป KKB x9999 บุคคลอื่น" },
  ];
  const next = markScbCounterparts(s);
  assert.equal(next.transactions[0].kind, "transfer");
  assert.equal(next.transactions[0].amount, 2000);
  assert.equal(next.transactions[0].note, "keep note");
  assert.equal(next.transactions[1].kind, "expense");
  assert.equal(markScbCounterparts(next), next);
  assert.equal(s.transactions[0].kind, "expense");
  const ambiguous = {
    ...s,
    transactions: [s.transactions[0], { ...s.transactions[0], id: "same-amount-other-entry" }],
  };
  assert.equal(markScbCounterparts(ambiguous), ambiguous);
});

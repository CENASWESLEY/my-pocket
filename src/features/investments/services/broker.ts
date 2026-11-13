import type { FinanceState, Transaction } from "@/features/finance/types";
import { parseCsvRows, validIsoDate } from "@/features/finance/services/csv";
import type { InvestmentEntry, InvestmentLedger } from "../types";
import { entryKey, isInvestmentEntry, mergeInvestmentEntries } from "./ledger";

export const BROKER_CASH_TEMPLATE =
  "Date,Type,Currency,Amount,Fee,Counter Currency,Counter Amount,Reference\r\n2026-01-01,Deposit,THB,3500,0,,,deposit-001\r\n2026-01-02,FX,THB,3500,0,USD,100,fx-001\r\n";

/** Explicit interchange format, not an undocumented parser for a broker's PDF. */
export function parseBrokerCashCsv(text: string, fileName: string) {
  const rows = parseCsvRows(text),
    entries: InvestmentEntry[] = [],
    errors: string[] = [];
  const expected = [
    "date",
    "type",
    "currency",
    "amount",
    "fee",
    "counter currency",
    "counter amount",
    "reference",
  ];
  const headers = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  if (new Set(headers).size !== headers.length || expected.some((h) => !headers.includes(h)))
    return { entries, errors: ["กรุณาใช้แม่แบบกระแสเงินสด Dime ที่มีคอลัมน์ครบ"] };
  if (rows.length < 2) return { entries, errors: ["ไม่พบรายการในไฟล์"] };
  const references = new Set<string>();
  for (const [index, row] of rows.slice(1).entries()) {
    const get = (h: string) => (row[headers.indexOf(h)] ?? "").trim();
    const numeric = (s: string) => (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN);
    const type = get("type").toLowerCase(),
      currency = get("currency").toUpperCase(),
      counter = get("counter currency").toUpperCase();
    const amount = numeric(get("amount")),
      fee = get("fee") === "" ? 0 : numeric(get("fee")),
      reference = get("reference"),
      date = get("date");
    if (
      row.length !== headers.length ||
      !validIsoDate(date) ||
      !["deposit", "withdrawal", "fx"].includes(type) ||
      !/^[A-Z]{3}$/.test(currency) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(fee) ||
      fee < 0 ||
      !reference ||
      reference.length > 200 ||
      references.has(reference) ||
      (type === "fx"
        ? !/^[A-Z]{3}$/.test(counter) ||
          counter === currency ||
          !(numeric(get("counter amount")) > 0)
        : !!counter || !!get("counter amount"))
    ) {
      errors.push(`แถว ${index + 2}: ตรวจวันที่ ประเภท สกุลเงิน จำนวนเงิน และ Reference ที่ไม่ซ้ำ`);
      continue;
    }
    references.add(reference);
    const base = {
      symbol: "$CASH",
      price: 0,
      time: date + "T00:00:00",
      note: `Dime · ${fileName} · ${reference}${type === "fx" ? " · FX " + currency + " → " + counter : ""}`,
      cashFlow: type === "fx" ? ("fx" as const) : ("external" as const),
    };
    const make = (
      side: "Deposit" | "Withdrawal",
      quantity: number,
      curr: string,
      commission: number,
    ): InvestmentEntry => {
      const e = { ...base, id: crypto.randomUUID(), side, quantity, currency: curr, commission };
      return { ...e, sourceKey: entryKey(e) };
    };
    const next =
      type === "fx"
        ? [
            make("Withdrawal", amount, currency, fee),
            make("Deposit", numeric(get("counter amount")), counter, 0),
          ]
        : [make(type === "deposit" ? "Deposit" : "Withdrawal", amount, currency, fee)];
    if (next.every(isInvestmentEntry)) entries.push(...next);
    else errors.push(`แถว ${index + 2}: จำนวนเงินเกินขอบเขตที่รองรับ`);
  }
  return { entries, errors };
}

/** Different statement timestamps must be reviewed, not silently added as new capital. */
export function brokerCashImportPlan(existing: InvestmentEntry[], incoming: InvestmentEntry[]) {
  const merged = mergeInvestmentEntries(existing, incoming);
  const possibleDuplicates = merged.added.filter((e) =>
    existing.some(
      (old) =>
        old.side === e.side &&
        old.currency === e.currency &&
        old.symbol === "$CASH" &&
        Math.abs(old.quantity - e.quantity) < 1e-8 &&
        Math.abs(Date.parse(old.time + "Z") - Date.parse(e.time + "Z")) <= 3 * 86400000,
    ),
  );
  return { ...merged, possibleDuplicates };
}

const normalized = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase();
export function isBrokerBankTransfer(t: Transaction, ledger?: InvestmentLedger) {
  return (
    t.accountId === "scb-main" &&
    !!t.direction &&
    (ledger?.dimeBankDescriptions ?? []).some((d) => normalized(d) === normalized(t.description))
  );
}

/** Ownership is explicitly confirmed; no fuzzy surname or bank-wide ownership inference. */
export function classifyBrokerTransfers(state: FinanceState): FinanceState {
  let changed = false;
  const transactions = state.transactions.map((t) => {
    if (
      !isBrokerBankTransfer(t, state.investmentLedger) ||
      (t.kind === "transfer" && t.categoryId === "investment")
    )
      return t;
    changed = true;
    return {
      ...t,
      kind: "transfer" as const,
      categoryId: "investment",
      reviewed: true,
      classificationReason: "โอนระหว่าง SCB และ Dime ของฉัน",
    };
  });
  return changed ? { ...state, transactions } : state;
}

/** Read-only counterpart evidence. Never posts a second deposit into the investment ledger. */
export function brokerBankTransfers(transactions: Transaction[], ledger?: InvestmentLedger) {
  return transactions
    .filter((t) => isBrokerBankTransfer(t, ledger))
    .map((t) => ({
      transaction: t,
      direction: t.direction === "out" ? ("in" as const) : ("out" as const),
      funding: ledger?.entries.find(
        (e) => e.id === ledger.fundingLinks?.find((l) => l.bankTransactionId === t.id)?.entryId,
      ),
    }))
    .sort((a, b) => b.transaction.date.localeCompare(a.transaction.date));
}

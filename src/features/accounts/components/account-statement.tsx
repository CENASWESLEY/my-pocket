"use client";
import { useState } from "react";
import type { FinanceState, Period, Transaction } from "@/features/finance/types";
import { externalCashflow, selectPeriod } from "@/features/finance/services/calculations";
import { PeriodSelector } from "@/features/dashboard/components/period-selector";
import { TransactionList } from "@/features/transactions/components/transaction-list";
import { money } from "@/lib/format";

/** Trace each bank movement without treating a move between owned accounts as spending. */
export function AccountStatement({
  state,
  hidden,
  onEdit,
}: {
  state: FinanceState;
  hidden: boolean;
  onEdit: (t: Transaction) => void;
}) {
  const latest =
    [...state.transactions]
      .map((t) => t.date)
      .sort()
      .at(-1)
      ?.slice(0, 7) || "2026-10";
  const [period, setPeriod] = useState<Period>({ mode: "month", month: latest });
  const [account, setAccount] = useState("all");
  const [transfersOnly, setTransfersOnly] = useState(false);
  const accountIds = [...new Set(state.transactions.map((t) => t.accountId))];
  const accountName = (id: string) =>
    state.accounts?.find((a) => a.id === id)?.name ||
    (id === "scb-main" ? "SCB" : id === "dime-main" ? "Dime" : id === "manual" ? "บันทึกเอง" : id);
  const source = state.transactions.filter((t) => account === "all" || t.accountId === account);
  const selected = selectPeriod(source, period);
  const flows = externalCashflow(selected);
  const records = transfersOnly ? selected.filter((t) => t.kind === "transfer") : selected;
  const unspecifiedTransfers = selected.filter(
    (t) => t.kind === "transfer" && !t.direction && !t.bank,
  ).length;
  return (
    <section className="account-statement" aria-labelledby="account-statement-title">
      <div className="panel-heading">
        <div>
          <h2 id="account-statement-title">รายการเคลื่อนไหวบัญชี</h2>
          <p>ตรวจ Statement และรายการโอนภายใน กดชื่อรายการเพื่อแก้หมวดหรือบันทึก</p>
        </div>
      </div>
      <div className="account-statement-filters">
        <label>
          บัญชี
          <select value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="all">ทุกบัญชี</option>
            {accountIds.map((id) => (
              <option key={id} value={id}>
                {accountName(id)}
              </option>
            ))}
          </select>
        </label>
        <button
          className="button secondary"
          aria-pressed={transfersOnly}
          onClick={() => setTransfersOnly(!transfersOnly)}
        >
          {transfersOnly ? "แสดงเฉพาะโอนภายใน" : "ดูเฉพาะโอนภายใน"}
        </button>
      </div>
      <PeriodSelector
        period={period}
        dates={source.map((t) => t.date)}
        count={records.length}
        onChange={setPeriod}
      />
      <div className="account-flow-totals">
        <span>
          รับจากภายนอก<strong>{money(flows.externalIn, hidden, true)}</strong>
        </span>
        <span>
          จ่ายภายนอก<strong>{money(flows.externalOut, hidden, true)}</strong>
        </span>
        <span>
          โอนภายในออก<strong>{money(flows.internalOut, hidden, true)}</strong>
        </span>
        <span>
          โอนภายในเข้า<strong>{money(flows.internalIn, hidden, true)}</strong>
        </span>
      </div>
      <p className="source-note">
        โอนภายใน {flows.internalCount} รายการในช่วงนี้
        {unspecifiedTransfers > 0
          ? ` · ${unspecifiedTransfers} รายการยังไม่ระบุทิศทางเข้า–ออก จึงยังไม่รวมในยอดโอนเข้า–ออกข้างต้น`
          : ""}
        . โอนภายในย้ายเงินระหว่างบัญชีของคุณ ไม่นับเป็นรายได้หรือรายจ่ายในภาพรวม
        ยอดคงเหลือในตารางเป็นยอดหลังรายการจาก Statement ต้นฉบับ ไม่ใช่ยอดรวมทุกบัญชี
        และไม่สร้างรายการฝั่งรับขึ้นเองหากยังไม่มีข้อมูล
      </p>
      <TransactionList
        transactions={records}
        hidden={hidden}
        onEdit={onEdit}
        initialView="row"
        viewPreferenceKey="moneta.account-statement-view.v1"
        statement
        groupByMonth={period.mode !== "month"}
      />
    </section>
  );
}

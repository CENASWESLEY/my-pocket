"use client";
import { useState } from "react";
import { tr } from "@/lib/i18n";
import { money } from "@/lib/format";
import type { FinanceState } from "@/features/finance/types";
import { brokerBankTransfers } from "../services/broker";
import { portfolioSummary, SIDES } from "../services/ledger";
import type { InvestmentEntry } from "../types";
import { InvestmentCurrency, DualAmount } from "./dual-amount";

const delta = (e: InvestmentEntry) =>
  e.side === "Buy"
    ? -(e.quantity * e.price + e.commission)
    : e.side === "Sell"
      ? e.quantity * e.price - e.commission
      : e.side === "Withdrawal"
        ? -e.quantity - e.commission
        : e.side === "Opening"
          ? 0
          : e.quantity - e.commission;
/** Show native-currency broker balances, never mix USD with THB account snapshots. */
export function BrokerStatement({ state, hidden }: { state: FinanceState; hidden: boolean }) {
  const ledger = state.investmentLedger;
  const currencies = [
    ...new Set([
      ...(ledger?.entries ?? []).map((e) => e.currency),
      ...Object.keys(ledger?.openingCash ?? {}),
    ]),
  ].sort();
  const [currency, setCurrency] = useState(
    currencies.includes("USD") ? "USD" : (currencies[0] ?? "USD"),
  );
  const years = [
    ...new Set(
      (ledger?.entries ?? []).filter((e) => e.currency === currency).map((e) => e.time.slice(0, 4)),
    ),
  ]
    .sort()
    .reverse();
  const [year, setYear] = useState("");
  const currentYear = years.includes(year) ? year : years[0];
  const transfers = brokerBankTransfers(state.transactions, ledger);
  if (!ledger || (!ledger.entries.length && !transfers.length)) return null;
  const stats = portfolioSummary(ledger, currency);
  const format = (n: number) => <DualAmount value={n} currency={currency} hidden={hidden} />;
  const rows = ledger.entries
    .filter((e) => e.currency === currency && e.time.startsWith(currentYear ?? ""))
    .map((e, index) => ({ e, index }))
    .sort((a, b) => b.e.time.localeCompare(a.e.time) || b.index - a.index);
  return (
    <InvestmentCurrency quote={ledger.referenceFx}>
      <section className="panel broker-account-statement">
        <div className="panel-heading">
          <div>
            <h2>{tr("Statement และมูลค่าลงทุน Dime")}</h2>
            <p>
              {tr("จากสมุดลงทุน แสดงเงินสดรวมสินทรัพย์แยกแต่ละสกุลเงิน ไม่บวกซ้ำกับยอดบนบัตรบัญชี")}
            </p>
          </div>
          <label>
            {tr("สกุลเงิน")}
            <select
              aria-label={tr("สกุลเงิน Statement Dime")}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="broker-funding-metrics">
          <div>
            <span>{tr("เงินสดจากรายการ")}</span>
            <strong>{format(stats.cash)}</strong>
          </div>
          <div>
            <span>{tr("มูลค่าหุ้นคงเหลือ")}</span>
            <strong>{format(stats.securities)}</strong>
          </div>
          <div>
            <span>{tr("เงินสด + สินทรัพย์")}</span>
            <strong>{format(stats.value)}</strong>
          </div>
          <div>
            <span>
              {tr(stats.reviewRequired ? "กำไรรวมตามไฟล์ · รอตรวจจำนวนหุ้น" : "กำไรทั้งหมด")}
            </span>
            <strong className={stats.profit < 0 ? "negative" : "positive"}>
              {format(stats.profit)}
            </strong>
          </div>
        </div>
        <p className="footnote">
          {stats.reviewRequired && (
            <>
              {tr("มีข้อมูลรอตรวจหรือต้นทุนที่ไม่ครบ กำไรที่แสดงจึงยังยืนยันทั้งพอร์ตไม่ได้")}
              {" · "}
            </>
          )}
          {tr(
            stats.estimated
              ? "มูลค่าสินทรัพย์ประมาณการจากราคาซื้อขายล่าสุด ไม่ใช่ราคาตลาดปัจจุบัน"
              : "มูลค่าสินทรัพย์ใช้ราคาที่บันทึกไว้",
          )}
          {" · "}
          {tr("ยอดสรุปตลอดประวัติ ปีที่เลือกด้านล่างกรองเฉพาะรายการ")}
        </p>
        {!!transfers.length && (
          <details>
            <summary>{tr("หลักฐานเงินโอน SCB ↔ Dime (THB)")}</summary>
            <div className="broker-transfer-list">
              {transfers.map(({ transaction: t, direction, funding }) => (
                <article key={t.id}>
                  <div>
                    <time>{t.date}</time>
                    <strong>{tr(direction === "in" ? "SCB → Dime" : "Dime → SCB")}</strong>
                  </div>
                  <strong>{money(t.amount, hidden, true)}</strong>
                  <span>
                    {tr(funding ? "เชื่อมหลักฐานแล้ว ไม่เพิ่มเงินฝากซ้ำ" : "ยังไม่จับคู่")}
                  </span>
                </article>
              ))}
            </div>
          </details>
        )}
        <details>
          <summary>{tr("รายการเคลื่อนไหวเงินสดพอร์ต")}</summary>
          <label>
            {tr("ปี")}
            <select
              aria-label={tr("ปี Statement Dime")}
              value={currentYear ?? ""}
              onChange={(e) => setYear(e.target.value)}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <div className="broker-table-scroll">
            <table className="broker-table">
              <thead>
                <tr>
                  {["วันที่", "หุ้น", "ประเภท", "กระแสเงินสด", "หลักฐาน"].map((h) => (
                    <th key={h}>{tr(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ e }) => (
                  <tr key={e.id}>
                    <td>{e.time.replace("T", " ")}</td>
                    <th scope="row">{e.symbol}</th>
                    <td>
                      {e.cashFlow === "fx" ? "FX · " : ""}
                      {tr(SIDES[e.side])}
                    </td>
                    <td className={delta(e) < 0 ? "negative" : "positive"}>{format(delta(e))}</td>
                    <td>{hidden ? "••••" : e.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </InvestmentCurrency>
  );
}

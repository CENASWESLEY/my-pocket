"use client";

import { useMemo } from "react";
import { Icon } from "@/components/ui/icon";
import {
  categoryTotals,
  externalCashflow,
  summarize,
} from "@/features/finance/services/calculations";
import type { DailyBalance, FinanceState, Section, Transaction } from "@/features/finance/types";
import { StatementReport } from "@/features/import/components/statement-report";
import { money } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { CategoryChart } from "./charts";
import { OverviewChart } from "./overview-chart";

/** A presentation-only overview; all amounts come from the existing accounting services. */
export function OverviewWorkspace({
  state,
  transactions,
  chart,
  flows,
  summary,
  hidden,
  onNavigate,
  onStatementSelect,
}: {
  state: FinanceState;
  transactions: Transaction[];
  chart: DailyBalance[];
  flows: ReturnType<typeof externalCashflow>;
  summary: ReturnType<typeof summarize>;
  hidden: boolean;
  onNavigate: (section: Section) => void;
  onStatementSelect: (month: string) => void;
}) {
  const categories = useMemo(() => categoryTotals(transactions), [transactions]);
  const totalExpenses = categories.reduce((total, category) => total + category.amount, 0);
  return (
    <>
      <div className="overview-workspace">
        <div className="overview-primary">
          <div className="overview-flow-cards">
            <FlowCard
              label="เงินเข้า"
              amount={flows.externalIn}
              hidden={hidden}
              direction="incoming"
              note="รับจากภายนอก"
            />
            <FlowCard
              label="เงินออก"
              amount={flows.externalOut}
              hidden={hidden}
              direction="outgoing"
              note="รวมใช้จ่ายและลงทุน"
            />
          </div>
          <OverviewChart data={chart} transactions={transactions} hidden={hidden} />
          {summary.pending > 0 && (
            <button className="overview-review" onClick={() => onNavigate("transactions")}>
              <span className="overview-review-icon">
                <Icon name="sparkles" size={20} />
              </span>
              <span>
                <strong>
                  {tr("อีก ")}
                  {summary.pending}
                  {tr(" รายการ รอคุณช่วยดู")}
                </strong>
                <small>{tr("ตรวจหมวดให้ถูก แล้วภาพรวมจะแม่นยำขึ้น")}</small>
              </span>
              <Icon name="right" size={18} />
            </button>
          )}
        </div>
        <aside className="overview-insights" aria-label={tr("สรุปช่วงเวลาที่เลือก")}>
          <section className="overview-card overview-position">
            <div className="overview-card-heading">
              <h2>{tr("สรุปช่วงเวลาที่เลือก")}</h2>
              <Icon name="wallet" size={18} />
            </div>
            <div className="overview-net">
              <span>{tr("เงินเหลือในช่วงนี้")}</span>
              <strong className={flows.externalNet < 0 ? "negative" : "overview-net-amount"}>
                {money(flows.externalNet, hidden, true)}
              </strong>
              <small>{tr("เงินเข้า − เงินออก ไม่รวมโอนภายใน")}</small>
            </div>
            <div className="overview-closing">
              <span>{tr(state.statements?.length ? "ยอดเงินสดท้ายช่วง" : "จัดสรรลงทุนจริง")}</span>
              <strong>
                {money(
                  state.statements?.length
                    ? (chart.at(-1)?.balance ?? state.openingBalance)
                    : summary.investment,
                  hidden,
                  true,
                )}
              </strong>
              <small>
                {tr(
                  state.statements?.length
                    ? "ยอดคงเหลือตามรายการในบัญชี"
                    : "เงินที่เคลื่อนจากเงินสดไปลงทุน",
                )}
              </small>
            </div>
          </section>
          <section className="overview-card overview-spending">
            <div className="overview-card-heading">
              <h2>{tr("ใช้จ่ายกับอะไรบ้าง")}</h2>
              <Icon name="shopping" size={18} />
            </div>
            {categories.length ? (
              <>
                <div className="overview-donut">
                  <CategoryChart transactions={transactions} />
                  <div className="overview-donut-label">
                    <span>{tr("ค่าใช้จ่าย")}</span>
                    <strong>{money(totalExpenses, hidden)}</strong>
                  </div>
                </div>
                <p className="overview-category-caption">{tr("5 หมวดที่ใช้จ่ายสูงสุด")}</p>
                <div className="overview-category-list">
                  {categories.slice(0, 5).map((category) => (
                    <div key={category.id} className="overview-category-row">
                      <span className="overview-category-name">
                        <i style={{ background: category.color }} />
                        {tr(category.label)}
                      </span>
                      <strong>{money(category.amount, hidden)}</strong>
                      <div className="overview-category-track">
                        <span
                          style={{
                            width: `${(category.amount / totalExpenses) * 100}%`,
                            background: category.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="overview-empty">{tr("ยังไม่มีค่าใช้จ่ายในช่วงนี้")}</p>
            )}
            <button className="overview-detail-link" onClick={() => onNavigate("analytics")}>
              {tr("ดูรายละเอียดการใช้จ่าย")}
              <Icon name="right" size={15} />
            </button>
          </section>
        </aside>
      </div>
      {!!state.statements?.length && (
        <>
          <div className="info-note overview-data-note">
            <Icon name="help" />
            <p>
              {tr("หมวดทั้งหมดเป็นข้อเสนอเบื้องต้น · เงินเข้าที่ยังไม่ทราบวัตถุประสงค์")}{" "}
              {money(summary.unclassifiedIn, hidden, true)}
              {tr(" · เงินออกที่ยังไม่ทราบวัตถุประสงค์")}{" "}
              {money(summary.unclassifiedOut, hidden, true)}
              {tr(" · ข้อมูลถึง")} {state.statements.at(-1)?.periodEnd}
            </p>
          </div>
          <StatementReport
            cards
            statements={state.statements}
            transactions={state.transactions}
            hidden={hidden}
            onSelect={onStatementSelect}
          />
        </>
      )}
    </>
  );
}

function FlowCard({
  label,
  amount,
  hidden,
  direction,
  note,
}: {
  label: string;
  amount: number;
  hidden: boolean;
  direction: "incoming" | "outgoing";
  note: string;
}) {
  const formatted = money(amount, hidden, true);
  const hasCurrencyPrefix = /^THB\s/.test(formatted);
  return (
    <section className={`overview-card overview-flow ${direction}`}>
      <div className="overview-card-heading">
        <h2>{tr(label)}</h2>
        <span className="overview-flow-icon">
          <Icon name={direction} size={20} />
        </span>
      </div>
      <strong className={direction === "incoming" ? "positive" : "negative"}>
        {hasCurrencyPrefix ? (
          <>
            <span className="overview-currency">THB </span>
            <span>{formatted.slice(4)}</span>
          </>
        ) : (
          formatted
        )}
      </strong>
      <div className="overview-flow-caption">
        <span>{tr(note)}</span>
        <span>{tr("ไม่รวมโอนภายใน")}</span>
      </div>
    </section>
  );
}

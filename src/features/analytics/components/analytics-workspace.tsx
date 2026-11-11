import { Icon } from "@/components/ui/icon";
import {
  categoryTotals,
  summarize,
  externalCashflow,
} from "@/features/finance/services/calculations";
import type { Period, Transaction } from "@/features/finance/types";
import { money, shortDate, monthLabel } from "@/lib/format";
import { HistoryChart } from "@/features/dashboard/components/charts";
import { externalCashDelta } from "@/features/finance/services/calculations";

/** Explain actual expense patterns with traceable category totals and explicit scope. */
export function AnalyticsWorkspace({
  transactions,
  allTransactions,
  hidden,
  coverageDates,
  period,
  onMonthSelect,
  onEdit,
}: {
  transactions: Transaction[];
  allTransactions: Transaction[];
  hidden: boolean;
  coverageDates?: string[];
  period: Period;
  onMonthSelect: (month: string) => void;
  onEdit: (transaction: Transaction) => void;
}) {
  const categories = categoryTotals(transactions),
    summary = summarize(transactions);
  const flows = externalCashflow(transactions);
  const remainingRate = summary.income
    ? ((summary.income - summary.expenses) / summary.income) * 100
    : 0;
  const bankMode = transactions.some((item) => !!item.bank);
  const classifiedRate = flows.externalOut
    ? ((flows.externalOut - summary.unclassifiedOut) / flows.externalOut) * 100
    : 0;
  return (
    <>
      <div className="metrics three">
        <div className="metric">
          <span>{bankMode ? "ค่าใช้จ่ายตามหมวดที่เสนอ" : "รายจ่ายในช่วงที่เลือก"}</span>
          <strong className="negative">{money(summary.expenses, hidden)}</strong>
          <small>ไม่นับโอนภายในและเงินลงทุน</small>
        </div>
        <div className="metric">
          <span>{bankMode ? "จำแนกวัตถุประสงค์เงินออก" : "เหลือหลังการใช้ชีวิต"}</span>
          <strong className={bankMode ? "" : "remaining"}>
            {(bankMode ? classifiedRate : remainingRate).toFixed(1)}%
          </strong>
          <small>
            {bankMode
              ? "ยังไม่ใช่อัตราออม รายการโอนต้องตรวจเพิ่ม"
              : "ก่อนกันเงินลงทุนและเป้าหมายออม"}
          </small>
        </div>
        <div className="metric">
          <span>หมวดที่ใช้จ่ายมากที่สุด</span>
          <strong className="metric-category">{categories[0]?.label ?? "ยังไม่มีข้อมูล"}</strong>
          <small>
            {categories[0] ? money(categories[0].amount, hidden) : "เริ่มจากนำเข้ารายการ"}
          </small>
        </div>
      </div>
      <div className="analytics-stack">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>เงินเข้าและเงินออกทุกเดือน</h2>
              <p>ไม่รวมโอนภายใน · กดแท่งหรือปุ่มเดือนเพื่อดูรายละเอียด</p>
            </div>
            <div className="chart-legend">
              <span>
                <i style={{ background: "var(--green)" }} />
                เงินเข้า
              </span>
              <span>
                <i style={{ background: "var(--red)" }} />
                เงินออก
              </span>
            </div>
          </div>
          <HistoryChart
            transactions={allTransactions}
            hidden={hidden}
            coverageDates={coverageDates}
            selectedMonth={period.mode === "month" ? period.month : undefined}
            onMonthSelect={onMonthSelect}
          />
          <p className="footnote">ช่วงที่ยังไม่มีข้อมูลไม่ใช่หลักฐานว่าไม่มีการใช้จ่าย</p>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>รายการและ Statement ตามหมวด</h2>
              <p>
                {period.mode === "month"
                  ? monthLabel(period.month)
                  : period.mode === "year"
                    ? `ปี ${Number(period.month.slice(0, 4)) + 543}`
                    : "ทุกเดือน"}{" "}
                · กดหมวดเพื่อเปิด / ปิดรายการ
              </p>
            </div>
          </div>
          {categories.length ? (
            <>
              <div className="category-detail-list">
                {categories.map((item) => (
                  <details key={item.id} className="category-detail">
                    <summary>
                      <span>
                        {item.label}
                        <small>
                          {
                            transactions.filter(
                              (t) => t.kind === "expense" && t.categoryId === item.id,
                            ).length
                          }{" "}
                          รายการ
                        </small>
                      </span>
                      <strong className="negative">{money(item.amount, hidden, true)}</strong>
                      <small>{((item.amount / summary.expenses) * 100).toFixed(1)}%</small>
                      <Icon name="down" size={18} />
                    </summary>
                    <AnalyticsRecords
                      transactions={transactions.filter(
                        (t) => t.kind === "expense" && t.categoryId === item.id,
                      )}
                      hidden={hidden}
                      onEdit={onEdit}
                    />
                  </details>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <Icon name="chart" size={30} />
              <p>ยังไม่มีรายจ่ายในช่วงนี้</p>
            </div>
          )}
          <details className="category-detail">
            <summary>
              <span>
                เงินเข้า
                <small>{transactions.filter((t) => externalCashDelta(t) > 0).length} รายการ</small>
              </span>
              <strong>{money(flows.externalIn, hidden, true)}</strong>
              <Icon name="down" size={18} />
            </summary>
            <AnalyticsRecords
              transactions={transactions.filter((t) => externalCashDelta(t) > 0)}
              hidden={hidden}
              onEdit={onEdit}
            />
          </details>
          <details className="category-detail">
            <summary>
              <span>
                เงินออกประเภทอื่น / รอตรวจ
                <small>เงินลงทุนและรายการรอจัดหมวด ไม่รวมโอนภายใน</small>
              </span>
              <strong className="negative">
                {money(flows.externalOut - summary.expenses, hidden, true)}
              </strong>
              <Icon name="down" size={18} />
            </summary>
            <AnalyticsRecords
              transactions={transactions.filter(
                (t) => externalCashDelta(t) < 0 && t.kind !== "expense",
              )}
              hidden={hidden}
              onEdit={onEdit}
            />
          </details>
        </section>
      </div>
      <div className="info-note">
        <Icon name="help" size={20} />
        <p>
          ผลวิเคราะห์อ้างอิงเฉพาะรายการที่มีในระบบ
          รายการโอนที่ยังไม่ทราบวัตถุประสงค์ควรตรวจหมวดก่อนใช้วางแผน
        </p>
      </div>
    </>
  );
}

/** Trace a category total to its original statement lines and editable records. */
function AnalyticsRecords({
  transactions,
  hidden,
  onEdit,
}: {
  transactions: Transaction[];
  hidden: boolean;
  onEdit: (t: Transaction) => void;
}) {
  return (
    <div className="analytics-records">
      {[...transactions]
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || (b.bank?.time || "").localeCompare(a.bank?.time || ""),
        )
        .map((t) => (
          <button key={t.id} onClick={() => onEdit(t)}>
            <span>
              <strong>{t.description}</strong>
              <small>
                {shortDate(t.date)} {Number(t.date.slice(0, 4)) + 543} {t.bank?.time || ""}
              </small>
              {t.note && <small>{t.note}</small>}
              <small>{t.bank ? `${t.bank.fileName} · หน้า ${t.bank.page}` : "บันทึกในระบบ"}</small>
            </span>
            <span className={externalCashDelta(t) < 0 ? "negative" : "positive"}>
              {externalCashDelta(t) < 0 ? "−" : "+"}
              {money(t.amount, hidden, true)}
              <Icon name="edit" size={15} />
            </span>
          </button>
        ))}
      {!transactions.length && <p className="source-note">ไม่มีรายการในช่วงที่เลือก</p>}
    </div>
  );
}

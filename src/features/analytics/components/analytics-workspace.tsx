import { tr, yearOffset } from "@/lib/i18n";
import { Icon } from "@/components/ui/icon";
import {
  categoryTotals,
  summarize,
  externalCashflow,
  inflowBreakdown,
} from "@/features/finance/services/calculations";
import type { Period, Transaction } from "@/features/finance/types";
import { money, shortDate, monthLabel } from "@/lib/format";
import { HistoryChart } from "@/features/dashboard/components/charts";
import { YearSelector } from "@/features/dashboard/components/year-selector";
import { externalCashDelta } from "@/features/finance/services/calculations";
/** Explain actual expense patterns with traceable category totals and explicit scope. */
export function AnalyticsWorkspace({
  transactions,
  allTransactions,
  hidden,
  coverageDates,
  period,
  onMonthSelect,
  onYearSelect,
  onEdit,
}: {
  transactions: Transaction[];
  allTransactions: Transaction[];
  hidden: boolean;
  coverageDates?: string[];
  period: Period;
  onMonthSelect: (month: string) => void;
  onYearSelect: (year: string) => void;
  onEdit: (transaction: Transaction) => void;
}) {
  const categories = categoryTotals(transactions),
    summary = summarize(transactions);
  const flows = externalCashflow(transactions);
  const inflows = inflowBreakdown(transactions);
  const year = period.month.slice(0, 4);
  const years = [
    ...new Set(
      [...allTransactions.map((item) => item.date), ...(coverageDates ?? []), period.month].map(
        (date) => date.slice(0, 4),
      ),
    ),
  ].sort();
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
          <span>{tr(bankMode ? tr("ค่าใช้จ่ายตามหมวดที่เสนอ") : tr("รายจ่ายในช่วงที่เลือก"))}</span>
          <strong className="negative">{tr(money(summary.expenses, hidden))}</strong>
          <small>{tr("ไม่นับโอนภายในและเงินลงทุน")}</small>
        </div>
        <div className="metric">
          <span>{tr(bankMode ? tr("จำแนกวัตถุประสงค์เงินออก") : tr("เหลือหลังการใช้ชีวิต"))}</span>
          <strong className={bankMode ? "" : "remaining"}>
            {tr((bankMode ? classifiedRate : remainingRate).toFixed(1))}
            {tr("%")}
          </strong>
          <small>
            {tr(
              bankMode
                ? tr("ยังไม่ใช่อัตราออม รายการโอนต้องตรวจเพิ่ม")
                : tr("ก่อนกันเงินลงทุนและเป้าหมายออม"),
            )}
          </small>
        </div>
        <div className="metric">
          <span>{tr("หมวดที่ใช้จ่ายมากที่สุด")}</span>
          <strong className="metric-category">
            {tr(categories[0]?.label ?? tr("ยังไม่มีข้อมูล"))}
          </strong>
          <small>
            {tr(categories[0] ? money(categories[0].amount, hidden) : tr("เริ่มจากนำเข้ารายการ"))}
          </small>
        </div>
      </div>
      <div className="analytics-stack">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{tr("เงินเข้าและเงินออกทุกเดือน")}</h2>
              <p>{tr("ไม่รวมโอนภายใน \u00B7 กดแท่งหรือปุ่มเดือนเพื่อดูรายละเอียด")}</p>
            </div>
            <div className="analytics-chart-controls">
              <YearSelector
                years={years}
                year={year}
                onChange={onYearSelect}
                label="ปีของกราฟวิเคราะห์"
              />
              <div className="chart-legend">
                <span>
                  <i style={{ background: "var(--green)" }} />
                  {tr("เงินเข้า")}
                </span>
                <span>
                  <i style={{ background: "var(--red)" }} />
                  {tr("เงินออก")}
                </span>
              </div>
            </div>
          </div>
          <HistoryChart
            transactions={allTransactions}
            hidden={hidden}
            year={year}
            selectedMonth={period.mode === "month" ? period.month : undefined}
            onMonthSelect={onMonthSelect}
          />
          <p className="footnote">{tr("ช่วงที่ยังไม่มีข้อมูลไม่ใช่หลักฐานว่าไม่มีการใช้จ่าย")}</p>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{tr("รายการและ Statement ตามหมวด")}</h2>
              <p>
                {tr(
                  period.mode === "month"
                    ? monthLabel(period.month)
                    : period.mode === "year"
                      ? tr(`ปี ${Number(period.month.slice(0, 4)) + yearOffset()}`)
                      : tr("ทุกเดือน"),
                )}
                {tr(" ")}
                {tr("\u00B7 กดหมวดเพื่อเปิด / ปิดรายการ")}
              </p>
            </div>
          </div>
          {tr(
            categories.length ? (
              <>
                <div className="category-detail-list">
                  {tr(
                    categories.map((item) => (
                      <details key={item.id} className="category-detail">
                        <summary>
                          <span>
                            {tr(item.label)}
                            <small>
                              {tr(
                                transactions.filter(
                                  (t) => t.kind === "expense" && t.categoryId === item.id,
                                ).length,
                              )}
                              {tr(" ")}
                              {tr("รายการ")}
                            </small>
                          </span>
                          <strong className="negative">
                            {tr(money(item.amount, hidden, true))}
                          </strong>
                          <small>
                            {tr(((item.amount / summary.expenses) * 100).toFixed(1))}
                            {tr("%")}
                          </small>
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
                    )),
                  )}
                </div>
              </>
            ) : (
              <div className="empty-state">
                <Icon name="chart" size={30} />
                <p>{tr("ยังไม่มีรายจ่ายในช่วงนี้")}</p>
              </div>
            ),
          )}
          <div className="inflow-groups" aria-label={tr("แยกเงินเข้าแต่ละประเภท")}>
            {[
              {
                id: "salary",
                label: "เงินเดือน",
                records: inflows.salary,
                total: inflows.salaryTotal,
                color: "#17a999",
              },
              {
                id: "other",
                label: "เงินเข้าอื่น",
                records: inflows.other,
                total: inflows.otherTotal,
                color: "#39b79c",
              },
            ].map((group) => (
              <details className="category-detail" key={group.id}>
                <summary>
                  <span>
                    <i className="category-group-dot" style={{ background: group.color }} />
                    {tr(group.label)}
                    <small>
                      {group.records.length}
                      {tr(" รายการ")}
                    </small>
                  </span>
                  <strong className="positive">{money(group.total, hidden, true)}</strong>
                  <Icon name="down" size={18} />
                </summary>
                <AnalyticsRecords transactions={group.records} hidden={hidden} onEdit={onEdit} />
              </details>
            ))}
          </div>
          <details className="category-detail">
            <summary>
              <span>
                {tr("เงินออกประเภทอื่น / รอตรวจ")}
                <small>{tr("เงินลงทุนและรายการรอจัดหมวด ไม่รวมโอนภายใน")}</small>
              </span>
              <strong className="negative">
                {tr(money(flows.externalOut - summary.expenses, hidden, true))}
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
          {tr(
            "ผลวิเคราะห์อ้างอิงเฉพาะรายการที่มีในระบบ รายการโอนที่ยังไม่ทราบวัตถุประสงค์ควรตรวจหมวดก่อนใช้วางแผน",
          )}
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
      {tr(
        [...transactions]
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              (b.bank?.time || "").localeCompare(a.bank?.time || ""),
          )
          .map((t) => (
            <button key={t.id} onClick={() => onEdit(t)}>
              <span>
                <strong>{t.source === "demo" ? tr(t.description) : t.description}</strong>
                <small>
                  {tr(shortDate(t.date))} {tr(Number(t.date.slice(0, 4)) + yearOffset())}{" "}
                  {tr(t.bank?.time || "")}
                </small>
                {tr(t.note && <small>{t.note}</small>)}
                <small>
                  {tr(t.bank ? tr(`${t.bank.fileName} · หน้า ${t.bank.page}`) : tr("บันทึกในระบบ"))}
                </small>
              </span>
              <span className={externalCashDelta(t) < 0 ? "negative" : "positive"}>
                {tr(externalCashDelta(t) < 0 ? "−" : "+")}
                {tr(money(t.amount, hidden, true))}
                <Icon name="edit" size={15} />
              </span>
            </button>
          )),
      )}
      {tr(!transactions.length && <p className="source-note">{tr("ไม่มีรายการในช่วงที่เลือก")}</p>)}
    </div>
  );
}

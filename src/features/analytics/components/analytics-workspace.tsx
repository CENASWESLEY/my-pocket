import { Icon } from "@/components/ui/icon";
import { categoryTotals, summarize } from "@/features/finance/services/calculations";
import type { Transaction } from "@/features/finance/types";
import { money } from "@/lib/format";
import { CategoryChart, HistoryChart } from "@/features/dashboard/components/charts";

/** Explain actual expense patterns with traceable category totals and explicit scope. */
export function AnalyticsWorkspace({
  transactions,
  allTransactions,
  hidden,
  coverageDates,
}: {
  transactions: Transaction[];
  allTransactions: Transaction[];
  hidden: boolean;
  coverageDates?: string[];
}) {
  const categories = categoryTotals(transactions),
    summary = summarize(transactions);
  const remainingRate = summary.income
    ? ((summary.income - summary.expenses) / summary.income) * 100
    : 0;
  const bankMode = transactions.some((item) => !!item.bank);
  const classifiedRate = summary.bankOut
    ? ((summary.bankOut - summary.unclassifiedOut) / summary.bankOut) * 100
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
      <div className="analytics-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>เงินเข้าและเงินออกทุกเดือน</h2>
              <p>ตลอดช่วงข้อมูลที่มี · เลื่อนกราฟเพื่อดูเดือนเพิ่มเติม</p>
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
          />
          <p className="footnote">ช่วงที่ยังไม่มีข้อมูลไม่ใช่หลักฐานว่าไม่มีการใช้จ่าย</p>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>ใช้เงินกับอะไรบ้าง</h2>
              <p>สัดส่วนตามช่วงที่เลือก</p>
            </div>
          </div>
          {categories.length ? (
            <>
              <div className="donut-wrap">
                <CategoryChart transactions={transactions} />
                <div className="donut-center">
                  <small>รายจ่ายรวม</small>
                  <strong>{money(summary.expenses, hidden)}</strong>
                </div>
              </div>
              <div className="category-breakdown">
                {categories.map((item) => (
                  <div key={item.id}>
                    <span>
                      <i className="color-dot" style={{ background: item.color }} />
                      {item.label}
                    </span>
                    <strong>{money(item.amount, hidden)}</strong>
                    <small>{((item.amount / summary.expenses) * 100).toFixed(1)}%</small>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <Icon name="chart" size={30} />
              <p>ยังไม่มีรายจ่ายในช่วงนี้</p>
            </div>
          )}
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

import { Icon } from "@/components/ui/icon";
import { monthLabel, money } from "@/lib/format";
import type { StatementRecord, Transaction } from "@/features/finance/types";

/** Show complete file-by-file evidence, with bank cash flows separate from classification. */
export function StatementReport({
  statements,
  transactions,
  hidden,
  onSelect,
  cards = false,
}: {
  statements: StatementRecord[];
  transactions: Transaction[];
  hidden: boolean;
  onSelect: (month: string) => void;
  cards?: boolean;
}) {
  if (!statements.length) return null;
  const ordered = [...statements].sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const credit = ordered.reduce((sum, item) => sum + item.credit, 0),
    debit = ordered.reduce((sum, item) => sum + item.debit, 0);
  return (
    <section className="panel statement-report">
      <div className="panel-heading">
        <div>
          <h2>ข้อมูลจริงจาก Statement SCB</h2>
          <p>
            {ordered.length} ไฟล์ · {ordered.reduce((sum, item) => sum + item.pages, 0)} หน้า ·{" "}
            {ordered.reduce((sum, item) => sum + item.rows, 0)} รายการ · {ordered[0].periodStart}{" "}
            ถึง {ordered.at(-1)?.periodEnd}
          </p>
        </div>
        <span className="subtle-badge">
          <Icon name="shield" size={14} /> ตรวจยอดครบ
        </span>
      </div>
      <div className="info-note">
        <Icon name="help" size={18} />
        <p>
          เงินเข้า–ออกตามบัญชีไม่เท่ากับรายได้–รายจ่ายเพื่อการใช้ชีวิต
          หมวดที่เสนอจากชื่อร้านและโน้ตยังแก้ไขได้ เงินโอนที่ไม่ทราบวัตถุประสงค์จะรอตรวจ
        </p>
      </div>
      {cards ? (
        <>
          <div className="statement-card-grid">
            {ordered.map((item) => {
              const payroll = transactions
                .filter(
                  (record) =>
                    record.bank?.fileHash === item.fileHash &&
                    record.categoryId === "salary" &&
                    record.direction === "in",
                )
                .reduce((sum, record) => sum + record.amount, 0);
              const checked = Object.values(item.checks).every(Boolean);
              return (
                <article className="statement-card" key={item.id}>
                  <div className="statement-card-heading">
                    <h3>{monthLabel(item.periodStart.slice(0, 7))}</h3>
                    <span className={`status ${checked ? "confirmed" : "pending"}`}>
                      {checked ? "ตรงต้นฉบับ" : "ต้องตรวจ"}
                    </span>
                  </div>
                  <div className="statement-card-balance">
                    <span>ยอดคงเหลือปลายงวด</span>
                    <strong className="closing-balance">
                      {money(item.closingBalance, hidden, true)}
                    </strong>
                  </div>
                  <dl className="statement-card-values">
                    <div>
                      <dt>เงินเข้าต้นฉบับ · รวมโอน</dt>
                      <dd className="positive">{money(item.credit, hidden, true)}</dd>
                    </div>
                    <div>
                      <dt>เงินออกต้นฉบับ · รวมโอน</dt>
                      <dd className="negative">{money(item.debit, hidden, true)}</dd>
                    </div>
                    <div>
                      <dt>สุทธิในบัญชี · รวมโอน</dt>
                      <dd className="remaining">{money(item.credit - item.debit, hidden, true)}</dd>
                    </div>
                    <div>
                      <dt>PAY นายจ้าง</dt>
                      <dd>{money(payroll, hidden, true)}</dd>
                    </div>
                  </dl>
                  <div className="statement-card-source">
                    <span>
                      {item.rows} รายการ · {item.pages} หน้า
                    </span>
                    <small>
                      {item.periodStart} ถึง {item.periodEnd}
                    </small>
                    <small>{item.fileName}</small>
                  </div>
                  <button
                    className="statement-card-link"
                    onClick={() => onSelect(item.periodStart.slice(0, 7))}
                    aria-label={`ดูรายการ ${monthLabel(item.periodStart.slice(0, 7))} จาก ${item.fileName}`}
                  >
                    ดูรายการเดือนนี้
                    <Icon name="right" size={16} />
                  </button>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <div className="table-wrap">
          <table className="statement-table">
            <thead>
              <tr>
                <th>เดือน / ไฟล์</th>
                <th>รายการ</th>
                <th>เงินเข้า</th>
                <th>เงินออก</th>
                <th>ยอดปลายงวด</th>
                <th>PAY นายจ้าง</th>
                <th>ตรวจยอด</th>
              </tr>
            </thead>
            <tbody>
              {ordered.map((item) => {
                const payroll = transactions
                  .filter(
                    (record) =>
                      record.bank?.fileHash === item.fileHash &&
                      record.categoryId === "salary" &&
                      record.direction === "in",
                  )
                  .reduce((sum, record) => sum + record.amount, 0);
                return (
                  <tr key={item.id}>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => onSelect(item.periodStart.slice(0, 7))}
                      >
                        {monthLabel(item.periodStart.slice(0, 7))}
                      </button>
                      <small>
                        {item.fileName}
                        {item.periodEnd.slice(-2) !==
                        new Date(
                          Date.UTC(
                            Number(item.periodEnd.slice(0, 4)),
                            Number(item.periodEnd.slice(5, 7)),
                            0,
                          ),
                        )
                          .getUTCDate()
                          .toString()
                          ? " · ไม่เต็มเดือน"
                          : ""}
                      </small>
                    </td>
                    <td>{item.rows}</td>
                    <td className="positive">{money(item.credit, hidden, true)}</td>
                    <td className="negative">{money(item.debit, hidden, true)}</td>
                    <td className="closing-balance">{money(item.closingBalance, hidden, true)}</td>
                    <td>{money(payroll, hidden, true)}</td>
                    <td>
                      <span className="status confirmed">
                        {Object.values(item.checks).every(Boolean) ? "ตรงต้นฉบับ" : "ต้องตรวจ"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th>รวมช่วงข้อมูล</th>
                <td>{ordered.reduce((sum, item) => sum + item.rows, 0)}</td>
                <td>{money(credit, hidden, true)}</td>
                <td className="negative">{money(debit, hidden, true)}</td>
                <td className="remaining">
                  {money(ordered.at(-1)?.closingBalance ?? 0, hidden, true)}
                </td>
                <td colSpan={2} className="remaining">
                  สุทธิ {money(credit - debit, hidden, true)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

import { tr } from "@/lib/i18n";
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
          <h2>{tr("ข้อมูลจริงจาก Statement SCB")}</h2>
          <p>
            {tr(ordered.length)}
            {tr(" ไฟล์ \u00B7 ")}
            {tr(ordered.reduce((sum, item) => sum + item.pages, 0))}
            {tr(" หน้า \u00B7")}
            {tr(" ")}
            {tr(ordered.reduce((sum, item) => sum + item.rows, 0))}
            {tr(" รายการ \u00B7 ")}
            {tr(ordered[0].periodStart)}
            {tr(" ")}
            {tr("ถึง ")}
            {tr(ordered.at(-1)?.periodEnd)}
          </p>
        </div>
        <span className="subtle-badge">
          <Icon name="shield" size={14} />
          {tr(" ตรวจยอดครบ")}
        </span>
      </div>
      <div className="info-note">
        <Icon name="help" size={18} />
        <p>
          {tr(
            "เงินเข้า\u2013ออกตามบัญชีไม่เท่ากับรายได้\u2013รายจ่ายเพื่อการใช้ชีวิต หมวดที่เสนอจากชื่อร้านและโน้ตยังแก้ไขได้ เงินโอนที่ไม่ทราบวัตถุประสงค์จะรอตรวจ",
          )}
        </p>
      </div>
      {tr(
        cards ? (
          <>
            <div className="statement-card-grid">
              {tr(
                ordered.map((item) => {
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
                        <h3>{tr(monthLabel(item.periodStart.slice(0, 7)))}</h3>
                        <span className={`status ${checked ? "confirmed" : "pending"}`}>
                          {tr(checked ? tr("ตรงต้นฉบับ") : tr("ต้องตรวจ"))}
                        </span>
                      </div>
                      <div className="statement-card-balance">
                        <span>{tr("ยอดคงเหลือปลายงวด")}</span>
                        <strong className="closing-balance">
                          {tr(money(item.closingBalance, hidden, true))}
                        </strong>
                      </div>
                      <dl className="statement-card-values">
                        <div>
                          <dt>{tr("เงินเข้าต้นฉบับ \u00B7 รวมโอน")}</dt>
                          <dd className="positive">{tr(money(item.credit, hidden, true))}</dd>
                        </div>
                        <div>
                          <dt>{tr("เงินออกต้นฉบับ \u00B7 รวมโอน")}</dt>
                          <dd className="negative">{tr(money(item.debit, hidden, true))}</dd>
                        </div>
                        <div>
                          <dt>{tr("สุทธิในบัญชี \u00B7 รวมโอน")}</dt>
                          <dd className="remaining">
                            {tr(money(item.credit - item.debit, hidden, true))}
                          </dd>
                        </div>
                        <div>
                          <dt>{tr("PAY นายจ้าง")}</dt>
                          <dd>{tr(money(payroll, hidden, true))}</dd>
                        </div>
                      </dl>
                      <div className="statement-card-source">
                        <span>
                          {tr(item.rows)}
                          {tr(" รายการ \u00B7 ")}
                          {tr(item.pages)}
                          {tr(" หน้า")}
                        </span>
                        <small>
                          {tr(item.periodStart)}
                          {tr(" ถึง ")}
                          {tr(item.periodEnd)}
                        </small>
                        <small>{item.fileName}</small>
                      </div>
                      <button
                        className="statement-card-link"
                        onClick={() => onSelect(item.periodStart.slice(0, 7))}
                        aria-label={tr(
                          `ดูรายการ ${monthLabel(item.periodStart.slice(0, 7))} จาก ${item.fileName}`,
                        )}
                      >
                        {tr("ดูรายการเดือนนี้")}
                        <Icon name="right" size={16} />
                      </button>
                    </article>
                  );
                }),
              )}
            </div>
          </>
        ) : (
          <div className="table-wrap">
            <table className="statement-table">
              <thead>
                <tr>
                  <th>{tr("เดือน / ไฟล์")}</th>
                  <th>{tr("รายการ")}</th>
                  <th>{tr("เงินเข้า")}</th>
                  <th>{tr("เงินออก")}</th>
                  <th>{tr("ยอดปลายงวด")}</th>
                  <th>{tr("PAY นายจ้าง")}</th>
                  <th>{tr("ตรวจยอด")}</th>
                </tr>
              </thead>
              <tbody>
                {tr(
                  ordered.map((item) => {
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
                            {tr(monthLabel(item.periodStart.slice(0, 7)))}
                          </button>
                          <small>
                            {item.fileName}
                            {tr(
                              item.periodEnd.slice(-2) !==
                                new Date(
                                  Date.UTC(
                                    Number(item.periodEnd.slice(0, 4)),
                                    Number(item.periodEnd.slice(5, 7)),
                                    0,
                                  ),
                                )
                                  .getUTCDate()
                                  .toString()
                                ? tr(" \u00B7 ไม่เต็มเดือน")
                                : "",
                            )}
                          </small>
                        </td>
                        <td>{tr(item.rows)}</td>
                        <td className="positive">{tr(money(item.credit, hidden, true))}</td>
                        <td className="negative">{tr(money(item.debit, hidden, true))}</td>
                        <td className="closing-balance">
                          {tr(money(item.closingBalance, hidden, true))}
                        </td>
                        <td>{tr(money(payroll, hidden, true))}</td>
                        <td>
                          <span className="status confirmed">
                            {tr(
                              Object.values(item.checks).every(Boolean)
                                ? tr("ตรงต้นฉบับ")
                                : tr("ต้องตรวจ"),
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  }),
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th>{tr("รวมช่วงข้อมูล")}</th>
                  <td>{tr(ordered.reduce((sum, item) => sum + item.rows, 0))}</td>
                  <td>{tr(money(credit, hidden, true))}</td>
                  <td className="negative">{tr(money(debit, hidden, true))}</td>
                  <td className="remaining">
                    {tr(money(ordered.at(-1)?.closingBalance ?? 0, hidden, true))}
                  </td>
                  <td colSpan={2} className="remaining">
                    {tr("สุทธิ ")}
                    {tr(money(credit - debit, hidden, true))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ),
      )}
    </section>
  );
}

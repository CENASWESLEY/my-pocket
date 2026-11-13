"use client";
import { useState } from "react";
import { tr, uiLocale } from "@/lib/i18n";
import { YearSelector } from "@/features/dashboard/components/year-selector";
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
  const [selectedYear, setSelectedYear] = useState<string>();
  const years = [...new Set(statements.map((item) => item.periodStart.slice(0, 4)))].sort();
  const year = selectedYear && years.includes(selectedYear) ? selectedYear : (years.at(-1) ?? "");
  if (!statements.length) return null;
  const ordered = statements
    .filter((item) => !cards || item.periodStart.startsWith(`${year}-`))
    .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const verified = ordered.every((item) => Object.values(item.checks).every(Boolean));
  const credit = ordered.reduce((sum, item) => sum + item.credit, 0),
    debit = ordered.reduce((sum, item) => sum + item.debit, 0);
  return (
    <section className={`panel statement-report ${cards ? "statement-report-annual" : ""}`}>
      <div className="panel-heading">
        <div>
          <h2>{tr("ข้อมูลจริงจาก Statement SCB")}</h2>
          <p>
            {cards ? (
              tr("สรุปรายเดือนจากต้นฉบับ · รวมเงินโอนภายใน")
            ) : (
              <>
                {ordered.length}
                {tr(" ไฟล์ · ")}
                {ordered.reduce((sum, item) => sum + item.rows, 0)}
                {tr(" รายการ · ")}
                {ordered[0].periodStart}
                {tr(" ถึง ")}
                {ordered.at(-1)?.periodEnd}
              </>
            )}
          </p>
        </div>
        {cards ? (
          <YearSelector
            years={years}
            year={year}
            onChange={setSelectedYear}
            label="ปีของ Statement SCB"
          />
        ) : (
          <span className="subtle-badge">
            <Icon name="shield" size={14} />
            {tr(verified ? "ตรวจยอดครบ" : "ต้องตรวจ")}
          </span>
        )}
      </div>
      {cards ? (
        <div className="statement-year-summary">
          <span>
            <Icon name="file" size={15} />
            {ordered.length}
            {tr(" ไฟล์ · ")}
            {ordered.reduce((sum, item) => sum + item.rows, 0)}
            {tr(" รายการ")}
          </span>
          <span className={`status ${verified ? "confirmed" : "pending"}`}>
            <Icon name="shield" size={14} />
            {tr(verified ? "ตรวจยอดครบ" : "ต้องตรวจ")}
          </span>
        </div>
      ) : (
        <div className="info-note">
          <Icon name="help" size={18} />
          <p>
            {tr(
              "เงินเข้า–ออกตามบัญชีไม่เท่ากับรายได้–รายจ่ายเพื่อการใช้ชีวิต หมวดที่เสนอจากชื่อร้านและโน้ตยังแก้ไขได้ เงินโอนที่ไม่ทราบวัตถุประสงค์จะรอตรวจ",
            )}
          </p>
        </div>
      )}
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
                        <h3>
                          {new Intl.DateTimeFormat(uiLocale(), {
                            month: "long",
                            timeZone: "UTC",
                          }).format(new Date(`${item.periodStart}T12:00:00Z`))}
                        </h3>
                        <span className={`status ${checked ? "confirmed" : "pending"}`}>
                          <Icon name={checked ? "check" : "help"} size={13} />
                          {tr(checked ? "ตรงต้นฉบับ" : "ต้องตรวจ")}
                        </span>
                      </div>
                      <div className="statement-card-balance">
                        <span>{tr("ยอดคงเหลือปลายงวด")}</span>
                        <strong className="closing-balance">
                          {money(item.closingBalance, hidden, true)}
                        </strong>
                      </div>
                      <dl className="statement-card-values">
                        <div>
                          <dt>{tr("เงินเข้า · รวมโอน")}</dt>
                          <dd className="positive">{money(item.credit, hidden, true)}</dd>
                        </div>
                        <div>
                          <dt>{tr("เงินออก · รวมโอน")}</dt>
                          <dd className="negative">{money(item.debit, hidden, true)}</dd>
                        </div>
                      </dl>
                      <details className="statement-card-details">
                        <summary>
                          {tr("รายละเอียดและการตรวจยอด")}
                          <Icon name="down" size={15} />
                        </summary>
                        <dl>
                          <div>
                            <dt>{tr("ยอดยกมา")}</dt>
                            <dd>{money(item.openingBalance, hidden, true)}</dd>
                          </div>
                          <div>
                            <dt>{tr("สุทธิในบัญชี · รวมโอน")}</dt>
                            <dd>{money(item.credit - item.debit, hidden, true)}</dd>
                          </div>
                          <div>
                            <dt>{tr("เงินเดือนในบัญชี")}</dt>
                            <dd className="positive">{money(payroll, hidden, true)}</dd>
                          </div>
                        </dl>
                        <div className="statement-card-source">
                          <span>
                            {item.rows}
                            {tr(" รายการ · ")}
                            {item.pages}
                            {tr(" หน้า")}
                          </span>
                          <small>
                            {item.periodStart}
                            {tr(" ถึง ")}
                            {item.periodEnd}
                          </small>
                          <small>{item.fileName}</small>
                        </div>
                        <div className="statement-checks">
                          {Object.entries(item.checks).map(([key, passed]) => (
                            <span key={key} className={passed ? "positive" : "negative"}>
                              <Icon name={passed ? "check" : "help"} size={13} />
                              {tr(
                                (
                                  {
                                    debitMatches: "ยอดเงินออก",
                                    creditMatches: "ยอดเงินเข้า",
                                    debitCountMatches: "จำนวนรายการเงินออก",
                                    creditCountMatches: "จำนวนรายการเงินเข้า",
                                    closingMatches: "ยอดคงเหลือ",
                                  } as Record<string, string>
                                )[key] ?? key,
                              )}{" "}
                              · {tr(passed ? "ตรงต้นฉบับ" : "ต้องตรวจ")}
                            </span>
                          ))}
                        </div>
                      </details>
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

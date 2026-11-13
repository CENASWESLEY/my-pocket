"use client";
import { tr } from "@/lib/i18n";
import { positions, portfolioSummary } from "../services/ledger";
import type { InvestmentLedger } from "../types";
import { DualAmount } from "./dual-amount";

export function PortfolioReconciliation({
  ledger,
  currency,
  hidden,
}: {
  ledger: InvestmentLedger;
  currency: string;
  hidden: boolean;
}) {
  const s = portfolioSummary(ledger, currency),
    rows = positions(ledger).filter((p) => p.currency === currency);
  const amount = (v: number) => <DualAmount value={v} currency={currency} hidden={hidden} />;
  const count = (v: number) =>
    hidden ? "••••" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 12 }).format(v);
  const warnings =
    Number(s.estimated) +
    Number(s.hasShortHistory) +
    Number(s.minCash < -0.005) +
    Number(s.partial);
  return (
    <section className="panel broker-reconciliation">
      <div className="panel-heading">
        <div>
          <h2>{tr("ตรวจสอบยอดพอร์ต")}</h2>
          <p>{tr("คำนวณจากสมุดรายการ · แยกเงินทุนออกจากผลตอบแทน")}</p>
        </div>
        <span className="broker-status">{tr(warnings ? "มีจุดรอตรวจ" : "ยอดจากสมุดรายการ")}</span>
      </div>
      <div className="broker-equation">
        <div>
          <span>{tr("เงินสด")}</span>
          <strong>{amount(s.cash)}</strong>
        </div>
        <b>+</b>
        <div>
          <span>{tr("สินทรัพย์คงเหลือ")}</span>
          <strong>{amount(s.securities)}</strong>
        </div>
        <b>−</b>
        <div>
          <span>{tr("เงินทุนสุทธิ")}</span>
          <strong>{amount(s.capital)}</strong>
        </div>
        <b>=</b>
        <div>
          <span>{tr("ผลต่างมูลค่ากับเงินทุน")}</span>
          <strong className={s.returnFromFlows < 0 ? "negative" : "positive"}>
            {amount(s.returnFromFlows)}
          </strong>
        </div>
      </div>
      <div className="broker-health">
        {rows
          .filter((p) => p.reviewRequired)
          .map((p) => (
            <div className="broker-review-note" key={p.symbol}>
              <strong>
                {p.symbol}
                {" · " + tr("ข้อมูลยังไม่ยืนยัน")}
              </strong>
              <p>{hidden ? "••••" : p.reviewReason || tr("รอตรวจหน่วย / จำนวน / ค่าธรรมเนียม")}</p>
            </div>
          ))}
        <p>
          {tr(
            s.estimated
              ? "ประมาณการจากราคาซื้อขายล่าสุด ไม่ใช่ราคาตลาดปัจจุบัน"
              : "ใช้ราคาที่บันทึกไว้ตามวันที่ของแต่ละสินทรัพย์",
          )}
        </p>
        {s.hasShortHistory && (
          <p>
            {tr(
              "พบช่วงขายเกินจำนวนซื้อในไฟล์ โหมด Long / Short อาจไม่ตรงกับบัญชีที่ขายชอร์ตไม่ได้",
            )}
          </p>
        )}
        {s.minCash < -0.005 && (
          <p>
            {tr("เงินสดเคยติดลบ ตรวจเงินฝากหรือรายการแลกเงินที่อาจยังไม่ครบ")}
            {" · "}
            {amount(s.minCash)}
          </p>
        )}
        {s.partial && (
          <p>{tr("มีข้อมูลรอตรวจหรือต้นทุนที่ไม่ครบ กำไรที่แสดงจึงยังยืนยันทั้งพอร์ตไม่ได้")}</p>
        )}
      </div>
      <details>
        <summary>{tr("แยกกำไร ต้นทุน และราคาที่ใช้")}</summary>
        <dl className="broker-audit-totals">
          <div>
            <dt>{tr("กำไรซื้อขายที่ปิดแล้ว")}</dt>
            <dd>{amount(s.realized)}</dd>
          </div>
          <div>
            <dt>{tr("ปันผลสุทธิ")}</dt>
            <dd>{amount(s.dividends)}</dd>
          </div>
          <div>
            <dt>{tr("ค่าธรรมเนียมฝากถอน / แลกเงิน")}</dt>
            <dd>{amount(s.cashFees)}</dd>
          </div>
          <div>
            <dt>{tr("กำไรรับรู้รวมปันผลและค่าธรรมเนียมเงินสด")}</dt>
            <dd>{amount(s.realizedIncludingIncome)}</dd>
          </div>
          <div>
            <dt>{tr("กำไรที่ยังไม่ขาย")}</dt>
            <dd>{amount(s.unrealized)}</dd>
          </div>
        </dl>
        <div className="broker-table-scroll">
          <table className="broker-table">
            <thead>
              <tr>
                {[
                  "หุ้น",
                  "หน่วยคงเหลือ",
                  "ต้นทุนคงเหลือ",
                  "กำไรซื้อขายที่ปิดแล้ว",
                  "ราคาที่ใช้",
                  "วันที่ / ที่มา",
                ].map((h) => (
                  <th key={h}>{tr(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.symbol}>
                  <th scope="row">
                    {p.symbol}
                    {p.shortEntries.length > 0 && <small>{tr("เคยมีจำนวนหุ้นติดลบ")}</small>}
                  </th>
                  <td>{count(p.quantity)}</td>
                  <td>{amount(p.cost)}</td>
                  <td className={p.realized < 0 ? "negative" : "positive"}>{amount(p.realized)}</td>
                  <td>{p.quantity === 0 ? "—" : amount(p.price ?? p.lastPrice ?? 0)}</td>
                  <td>
                    {p.quantity === 0 ? (
                      tr("ปิดสถานะแล้ว")
                    ) : (
                      <>
                        {p.priceDate ?? p.lastTime ?? "—"}
                        <small>
                          {tr(
                            p.valuationSource === "recorded"
                              ? "ราคาที่บันทึก"
                              : "ราคาซื้อขายล่าสุด · ประมาณการ",
                          )}
                        </small>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="footnote">
          {tr(
            "FIFO และต้นทุนเฉลี่ยเปลี่ยนการแบ่งกำไรรับรู้กับกำไรที่ยังไม่ขาย แต่ไม่เปลี่ยนเงินสดหรือมูลค่าพอร์ตเมื่อใช้ราคาเดียวกัน",
          )}
        </p>
      </details>
    </section>
  );
}

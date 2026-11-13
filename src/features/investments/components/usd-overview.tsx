"use client";
import { useState, type FormEvent } from "react";
import { tr } from "@/lib/i18n";
import { Modal } from "@/components/ui/modal";
import type { InvestmentLedger, PortfolioReference } from "../types";
import { usdPortfolioReport } from "../services/usd-report";
import { isPortfolioReference } from "../services/portfolio-reference";
import { DualAmount } from "./dual-amount";

const labels = {
  value: "มูลค่าพอร์ต",
  cash: "เงินสด",
  securities: "มูลค่าหุ้นคงเหลือ",
  cost: "ต้นทุนหุ้นที่ยังถือ",
  realized: "กำไรที่รับรู้แล้วรวมปันผล",
  unrealized: "กำไรที่ยังไม่รับรู้",
  dividends: "ปันผลสุทธิ",
  profit: "กำไรทั้งหมด",
};
const amount = (value: number | undefined, hidden: boolean) => (
  <DualAmount value={value} currency="USD" hidden={hidden} />
);

/** Native USD totals with a separate observed-platform checkpoint, never a balancing adjustment. */
export function UsdOverview({
  ledger,
  hidden,
  onSave,
}: {
  ledger: InvestmentLedger;
  hidden: boolean;
  onSave: (next: InvestmentLedger) => boolean;
}) {
  const r = usdPortfolioReport(ledger),
    s = r.stats;
  const [editing, setEditing] = useState(false);
  const hasData =
    ledger.entries.some((e) => e.currency === "USD") || ledger.openingCash?.USD !== undefined;
  const figure = (v: number) => amount(hasData ? v : undefined, hidden);
  return (
    <>
      <section className="usd-overview" aria-label={tr("ภาพรวมพอร์ต USD")}>
        <div className="usd-heading">
          <div>
            <h2>{tr("พอร์ตลงทุน USD")}</h2>
            <p>{tr("เงินซื้อขาย ต้นทุน และกำไร ใช้ดอลลาร์ทั้งหมด")}</p>
          </div>
          <span className="broker-status">
            {tr(r.provisional ? "ยอดตามรายการ · มีจุดรอตรวจ" : "คำนวณจากสมุดรายการ")}
          </span>
        </div>
        <div className="usd-metrics">
          <article className="usd-metric usd-value">
            <span>
              {tr(r.valuationEstimated ? "มูลค่าพอร์ตประมาณการ" : "มูลค่าพอร์ตตามราคาที่บันทึก")}
            </span>
            <strong>{figure(s.value)}</strong>
            <p>
              {tr("เงินสด")} {figure(s.cash)}
            </p>
            <small>{tr("เงินสด + มูลค่าหุ้นคงเหลือ")}</small>
          </article>
          <article className="usd-metric">
            <span>{tr(labels.realized)}</span>
            <strong className={s.realizedIncludingIncome < 0 ? "negative" : "positive"}>
              {figure(s.realizedIncludingIncome)}
            </strong>
            <p>
              {tr("กำไรจากการขาย")} {figure(s.realized)}
            </p>
            <small>{tr("รวมปันผลสุทธิ หักค่าธรรมเนียมเงินสด")}</small>
          </article>
          <article className="usd-metric">
            <span>
              {tr(r.valuationEstimated ? "กำไรที่ยังไม่รับรู้ · ประมาณการ" : labels.unrealized)}
            </span>
            <strong className={s.unrealized < 0 ? "negative" : "positive"}>
              {figure(s.unrealized)}
            </strong>
            <p>
              {tr("ต้นทุนหุ้นที่ยังถือ")} {figure(s.cost)}
            </p>
            <small>{tr("มูลค่าหุ้น − ต้นทุนหุ้นที่ยังถือ")}</small>
          </article>
          <article className="usd-metric">
            <span>{tr(r.valuationEstimated ? "กำไรทั้งหมด · ประมาณการ" : labels.profit)}</span>
            <strong className={s.profit < 0 ? "negative" : "positive"}>{figure(s.profit)}</strong>
            <p>
              {tr("ปันผลสุทธิ")} {figure(s.dividends)}
            </p>
            <small>{tr("กำไรที่รับรู้แล้วรวมปันผล + กำไรที่ยังไม่รับรู้")}</small>
          </article>
        </div>
        <div className="usd-capital">
          <span>
            {tr("เงินเติมพอร์ตสุทธิ")} <b>{figure(s.capital)}</b>
          </span>
          <span>
            {tr("มูลค่าหุ้นคงเหลือ")} <b>{figure(s.securities)}</b>
          </span>
          <span>
            {tr("ค่าธรรมเนียมเงินสด")} <b>{figure(s.cashFees)}</b>
          </span>
        </div>
        {hasData && (
          <details className="usd-quality">
            <summary>
              {tr(
                r.valuationEstimated || r.provisional
                  ? "ก่อนเทียบยอดกับ TradingView มีข้อมูลที่ต้องตรวจ"
                  : "ที่มาของยอดและราคาที่ใช้",
              )}
            </summary>
            <ul>
              <li>
                {tr(
                  "กำไรจากการขาย = เงินขายสุทธิ − ต้นทุนที่จับคู่ รวมค่าธรรมเนียม และคงอยู่แม้ขายหมดแล้ว",
                )}
              </li>
              {!!r.missingPrices.length && (
                <li>
                  {tr("ยังไม่มีราคาตลาดที่บันทึกสำหรับ")}{" "}
                  {r.missingPrices.map((p) => p.symbol).join(", ")}
                  {" — "}
                  {tr("ใช้ราคาซื้อขายล่าสุดใน CSV ประมาณมูลค่า ไม่ใช่ราคาตลาดปัจจุบัน")}
                </li>
              )}
              {!!r.priceDates.length && (
                <li>
                  {tr("วันที่ของราคาที่บันทึก")}
                  {": "}
                  {r.priceDates.join(", ")}
                </li>
              )}
              {s.hasShortHistory && (
                <li>
                  {tr(
                    "พบช่วงขายเกินหุ้นที่มี โหมด Long / Short อาจทำให้กำไรต่างจากพอร์ตที่ถือหุ้นอย่างเดียว ตรวจจำนวนและลำดับรายการก่อนยืนยันยอด",
                  )}
                </li>
              )}
              {s.minCash < -0.005 && (
                <li>{tr("มีช่วงเงินสดติดลบ ตรวจเงินยกมาและประวัติฝากถอนให้ครบ")}</li>
              )}
              {s.reviewRequired && (
                <li>
                  {tr(
                    "มีสินทรัพย์ที่ยังไม่ยืนยันหน่วย จำนวน หรือค่าธรรมเนียม ดูเหตุผลในรายละเอียดหุ้น",
                  )}
                </li>
              )}
            </ul>
          </details>
        )}
      </section>
      <section className="panel usd-reference">
        <div className="panel-heading">
          <div>
            <h2>{tr("เทียบยอดกับ TradingView / Dime")}</h2>
            <p>{tr("ยอดอ้างอิงแยกจากการคำนวณ ไม่สร้างรายการปรับยอด")}</p>
          </div>
          <button className="button secondary" onClick={() => setEditing(true)}>
            {tr(r.observed ? "แก้ยอดอ้างอิง" : "เพิ่มยอดอ้างอิง USD")}
          </button>
        </div>
        {r.observed && r.differences ? (
          <>
            <p className="footnote">
              {r.observed.source}
              {" · "}
              {tr("วันที่บันทึก")} {r.observed.capturedDate}
            </p>
            <div className="broker-table-scroll">
              <table className="broker-table usd-reference-table">
                <thead>
                  <tr>
                    <th>{tr("ยอด USD")}</th>
                    <th>{tr("คำนวณจากรายการ")}</th>
                    <th>{tr("ยอดอ้างอิง")}</th>
                    <th>{tr("คำนวณ − อ้างอิง")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(labels) as Array<keyof typeof labels>).map((k) => (
                    <tr key={k}>
                      <td>
                        {tr(labels[k])}
                        {r.valuationEstimated &&
                          ["value", "securities", "unrealized", "profit"].includes(k) && (
                            <small>{tr("ประมาณการจากราคาที่มี")}</small>
                          )}
                      </td>
                      <td>{amount(r.computed[k], hidden)}</td>
                      <td>{amount(r.observed![k], hidden)}</td>
                      <td className={Math.abs(r.differences![k]) < 0.005 ? "" : "usd-difference"}>
                        {amount(r.differences![k], hidden)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="footnote">
              {tr(
                "ส่วนต่างเงินสดต้องตรวจรายการฝาก ถอน ซื้อขาย ปันผล และค่าธรรมเนียม ส่วนต่างราคาหุ้นต้องเทียบราคาและเวลาเดียวกัน",
              )}
            </p>
            {r.observed.note && <p className="footnote">{hidden ? "••••" : r.observed.note}</p>}
          </>
        ) : (
          <p className="footnote">
            {tr(
              "ใส่ยอดจากหน้าพอร์ตเพื่อดูว่าต่างกันที่เงินสด ต้นทุน หรือมูลค่าหุ้น โดยไม่แก้ประวัติซื้อขายให้ตรงตัวเลขเอง",
            )}
          </p>
        )}
      </section>
      {editing && (
        <ReferenceEditor
          reference={ledger.portfolioReference}
          onClose={() => setEditing(false)}
          onSave={(reference) => {
            if (onSave({ ...ledger, portfolioReference: reference })) setEditing(false);
          }}
        />
      )}
    </>
  );
}

function ReferenceEditor({
  reference,
  onClose,
  onSave,
}: {
  reference?: PortfolioReference;
  onClose: () => void;
  onSave: (r: PortfolioReference | undefined) => void;
}) {
  const [source, setSource] = useState(reference?.source ?? "TradingView");
  const [date, setDate] = useState(
    reference?.capturedDate ?? new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }),
  );
  const [note, setNote] = useState(reference?.note ?? "");
  const fields = ["cash", "securities", "realized", "unrealized", "dividends"] as const;
  const [values, setValues] = useState(
    Object.fromEntries(fields.map((k) => [k, reference ? String(reference[k]) : ""])) as Record<
      (typeof fields)[number],
      string
    >,
  );
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = {
      currency: "USD" as const,
      source: source.trim(),
      capturedDate: date,
      note: note.trim(),
      ...Object.fromEntries(fields.map((k) => [k, values[k].trim() ? Number(values[k]) : NaN])),
    } as PortfolioReference;
    if (!isPortfolioReference(next)) {
      setError(tr("กรอกยอด USD ทุกช่องและวันที่ให้ถูกต้อง ใส่ 0 หากไม่มี"));
      return;
    }
    onSave(next);
  }
  return (
    <Modal title={tr("ยอดอ้างอิงพอร์ต USD")} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <label>
          {tr("แหล่งที่มา")}
          <input
            required
            maxLength={100}
            value={source}
            onChange={(e) => setSource(e.target.value)}
          />
        </label>
        <label>
          {tr("วันที่บันทึก")}
          <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {fields.map((k) => (
          <label key={k}>
            {tr(labels[k])}
            {" (USD)"}
            <input
              required
              inputMode="decimal"
              value={values[k]}
              onChange={(e) => setValues({ ...values, [k]: e.target.value })}
            />
          </label>
        ))}
        <p className="footnote full">
          {tr(
            "กำไรที่รับรู้แล้วช่องนี้ใช้ยอดรวมปันผลตามหน้าสรุป แสดงปันผลแยกเพื่อเทียบข้อมูลโดยไม่บวกซ้ำ",
          )}
        </p>
        <label className="full">
          {tr("บันทึกเพิ่มเติม")}
          <textarea
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="negative full">
            {error}
          </p>
        )}
        <div className="form-actions full">
          {reference && (
            <button type="button" className="button secondary" onClick={() => onSave(undefined)}>
              {tr("ลบยอดอ้างอิง")}
            </button>
          )}
          <button className="button primary">{tr("บันทึกยอดอ้างอิง")}</button>
        </div>
      </form>
    </Modal>
  );
}

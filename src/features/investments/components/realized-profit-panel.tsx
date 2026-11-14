"use client";
import { useMemo, useState } from "react";
import { tr } from "@/lib/i18n";
import type { InvestmentLedger } from "../types";
import { assetKey, exportInvestmentCsv, portfolioSummary } from "../services/ledger";
import { downloadFile } from "@/features/finance/services/repository";
import { realizedTradeHistory, saleTurnover, type RealizedTrade } from "../services/realized";
import { DualAmount } from "./dual-amount";

export function RealizedProfitPanel({
  ledger,
  currency,
  hidden,
  onOpenAsset,
  onEditEntry,
}: {
  ledger: InvestmentLedger;
  currency: string;
  hidden: boolean;
  onOpenAsset: (key: string) => void;
  onEditEntry: (id: string) => void;
}) {
  const all = useMemo(
    () => realizedTradeHistory(ledger).filter((r) => r.currency === currency),
    [ledger, currency],
  );
  const [year, setYear] = useState("all"),
    [symbol, setSymbol] = useState("all"),
    [precision, setPrecision] = useState(false);
  const years = [...new Set(all.map((r) => r.time.slice(0, 4)))].sort().reverse(),
    symbols = [...new Set(all.map((r) => r.symbol))].sort();
  const rows = all.filter(
    (r) => (year === "all" || r.time.startsWith(year)) && (symbol === "all" || r.symbol === symbol),
  );
  const known = rows.filter((r) => r.profit !== undefined);
  const sales = useMemo(
    () => saleTurnover(ledger, currency, year, symbol),
    [ledger, currency, year, symbol],
  );
  const capital = useMemo(() => portfolioSummary(ledger, currency).capital, [ledger, currency]);
  const money = (n: number | undefined) => (
    <DualAmount value={n} currency={currency} hidden={hidden} nativeDigits={precision ? 12 : 2} />
  );
  const count = (n: number) =>
    hidden ? "••••" : n.toLocaleString("en-US", { maximumFractionDigits: 12 });
  const groups = new Map<string, RealizedTrade[]>();
  for (const r of rows) {
    if (!groups.has(r.symbol)) groups.set(r.symbol, []);
    groups.get(r.symbol)!.push(r);
  }
  const profit = (records: RealizedTrade[]) => records.reduce((s, r) => s + (r.profit ?? 0), 0);
  return (
    <section className="panel realized-profit-panel">
      <div className="panel-heading">
        <div>
          <h2>{tr("กำไรจากรายการที่ขายแล้ว")}</h2>
          <p>
            {tr("เงินขายรวมเงินต้นคืนกับกำไร หักเฉพาะต้นทุนของหุ้นที่ขายและค่าธรรมเนียมที่บันทึก")}
          </p>
        </div>
      </div>
      <div className="realized-controls">
        <label>
          {tr("ปีที่ขาย")}
          <select
            aria-label={tr("ปีที่ขาย")}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            <option value="all">{tr("สะสมทั้งหมด")}</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          {tr("หุ้น")}
          <select
            aria-label={tr("หุ้นที่ขายแล้ว")}
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
          >
            <option value="all">{tr("หุ้นทั้งหมด")}</option>
            {symbols.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="realized-precision">
          <input
            type="checkbox"
            checked={precision}
            onChange={(e) => setPrecision(e.target.checked)}
          />
          {tr("แสดงทศนิยม USD เต็ม")}
        </label>
      </div>
      <div className="realized-turnover-note">
        <strong>{tr("ยอดขายสะสมรวมเงินต้นที่หมุนซื้อขายซ้ำ")}</strong>
        <p>
          {tr(
            "เงินก้อนเดิมใช้ซื้อแล้วขายได้หลายรอบ ยอดขายรวมจึงสูงกว่าเงินเติมพอร์ต ไม่ใช่เงินใหม่ที่ได้รับหรือกำไรทั้งหมด",
          )}
        </p>
        <span>
          {tr("เงินทุนสุทธิทั้งพอร์ต")} {money(capital)}
        </span>
      </div>
      <div className="realized-totals">
        <div>
          <span>{tr("ยอดขายสะสมที่จับคู่ต้นทุนแล้ว")}</span>
          <strong>{money(known.reduce((s, r) => s + r.netProceeds, 0))}</strong>
        </div>
        <b>−</b>
        <div>
          <span>{tr("ต้นทุนที่จับคู่กับส่วนที่ขาย")}</span>
          <strong>{money(known.reduce((s, r) => s + (r.costBasis ?? 0), 0))}</strong>
        </div>
        <b>=</b>
        <div>
          <span>{tr("กำไรรับรู้ในช่วงที่เลือก")}</span>
          <strong className={profit(known) < 0 ? "negative" : "positive"}>
            {money(profit(known))}
          </strong>
        </div>
      </div>
      <p className="footnote">
        {tr(
          "เงินขายทั้งหมดเพิ่มเงินสดอยู่แล้ว ตารางนี้แยกกำไรออกจากเงินต้น ไม่สร้างเงินเข้าหรือกำไรซ้ำ",
        )}
        {" · "}
        {tr(ledger.costMethod === "fifo" ? "FIFO · ซื้อก่อนขายก่อน" : "ต้นทุนเฉลี่ยถ่วงน้ำหนัก")}
      </p>
      <details className="realized-sales-audit">
        <summary>
          {tr("ที่มาของยอดขายสะสม · รายการ Sell จริง")}
          {" ("}
          {sales.rows.length}
          {")"}
        </summary>
        <div className="realized-detail-actions">
          <p>
            {tr(
              "รวมจำนวนหุ้น × ราคาขาย − ค่าธรรมเนียม จากรายการ Sell ตามปีและหุ้นที่เลือก ไม่รวมรายการ Buy",
            )}
          </p>
          <button
            className="button secondary"
            disabled={!sales.rows.length}
            onClick={() =>
              downloadFile(
                "markpocket-sales.csv",
                exportInvestmentCsv(sales.rows),
                "text/csv;charset=utf-8",
              )
            }
          >
            {tr("ส่งออกรายการขายที่เลือก")}
          </button>
        </div>
        <p className="realized-sales-total">
          {tr("ยอดขายสุทธิจาก Sell จริง")} {money(sales.net)}
        </p>
        {rows.some((r) => r.positionSide === "short" || r.profit === undefined) && (
          <p className="footnote">
            {tr(
              "ตารางกำไรด้านบนจับคู่ตามวันที่ปิดสถานะ รวมรอบซื้อคืน Short ตามไฟล์ และรวมเฉพาะต้นทุนที่คำนวณได้ จึงอาจต่างจากยอด Sell จริงของช่วงที่เลือก",
            )}
          </p>
        )}
        <div className="broker-table-scroll">
          <table className="broker-table">
            <thead>
              <tr>
                {[
                  "วันที่ขาย / ปิดสถานะ",
                  "หุ้น",
                  "จำนวนที่ขาย / ปิด",
                  "ราคาขายต่อหน่วย",
                  "ค่าธรรมเนียม",
                  "ยอดขายสุทธิจาก Sell จริง",
                ].map((h) => (
                  <th key={h}>{tr(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sales.rows.map((e) => (
                <tr key={e.id}>
                  <td>{e.time.replace("T", " ")}</td>
                  <td>{e.symbol}</td>
                  <td>{count(e.quantity)}</td>
                  <td>{money(e.price)}</td>
                  <td>{money(e.commission)}</td>
                  <td>{money(e.quantity * e.price - e.commission)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {rows.some((r) => r.profit === undefined) && (
        <p className="source-note">
          {tr("บางรายการต้นทุนไม่ครบ แสดงเงินขายไว้ให้ตรวจ แต่ยังไม่รวมกำไรของรายการนั้น")}
        </p>
      )}
      {[...groups]
        .sort((a, b) => Math.abs(profit(b[1])) - Math.abs(profit(a[1])))
        .map(([ticker, events]) => (
          <details className="realized-stock" key={ticker} open={symbol === ticker}>
            <summary>
              <span>
                <strong>{ticker.split(":").at(-1)}</strong>
                <small>
                  {events.length}
                  {" " + tr("รายการปิดสถานะ")}
                  {events.some((r) => r.reviewRequired) ? " · " + tr("ข้อมูลยังรอตรวจ") : ""}
                </small>
              </span>
              <span className={profit(events) < 0 ? "negative" : "positive"}>
                {money(events.some((r) => r.profit !== undefined) ? profit(events) : undefined)}
              </span>
            </summary>
            <div className="realized-detail-actions">
              <p>{tr("กำไรที่ขายแล้วคงอยู่ แม้หุ้นตัวนี้จะไม่มีมูลค่าคงเหลือ")}</p>
              <button
                className="text-button"
                onClick={() => onOpenAsset(assetKey({ symbol: ticker, currency }))}
              >
                {tr("ดูประวัติซื้อและขายหุ้นนี้")}
              </button>
            </div>
            <div className="broker-table-scroll">
              <table className="broker-table">
                <thead>
                  <tr>
                    {[
                      "วันที่ขาย / ปิดสถานะ",
                      "จำนวนที่ขาย / ปิด",
                      "ราคาขายต่อหน่วย",
                      "เงินขายสุทธิของส่วนที่ปิด",
                      "ต้นทุนที่จับคู่กับส่วนที่ขาย",
                      "กำไรที่รับรู้",
                      "",
                    ].map((h, i) => (
                      <th key={i}>{tr(h)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {events.map((r) => (
                    <tr key={r.entryId}>
                      <td>
                        {r.time.replace("T", " ")}
                        {r.positionSide === "short" && (
                          <small>{tr("ซื้อคืนปิด Short ตามไฟล์")}</small>
                        )}
                      </td>
                      <td>{count(r.quantity)}</td>
                      <td>
                        {count(r.price)} {r.currency}
                      </td>
                      <td>
                        {money(r.netProceeds)}
                        <small>
                          {tr("ค่าธรรมเนียมปิดสถานะที่บันทึก")}
                          {" " + count(r.closingFee) + " " + r.currency}
                        </small>
                      </td>
                      <td>{money(r.costBasis)}</td>
                      <td
                        className={r.profit !== undefined && r.profit < 0 ? "negative" : "positive"}
                      >
                        {money(r.profit)}
                        {r.profit === undefined && <small>{tr("รอตรวจต้นทุน")}</small>}
                      </td>
                      <td>
                        <button
                          className="text-button"
                          aria-label={tr("แก้รายการปิดสถานะ") + " " + ticker + " " + r.time}
                          onClick={() => onEditEntry(r.entryId)}
                        >
                          {tr("แก้รายการ")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      {!rows.length && (
        <p className="source-note">{tr("ยังไม่มีรายการขายหรือปิดสถานะในช่วงที่เลือก")}</p>
      )}
    </section>
  );
}

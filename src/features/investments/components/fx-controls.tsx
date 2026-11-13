"use client";
import { useEffect, useRef, useState } from "react";
import { tr } from "@/lib/i18n";
import type { InvestmentLedger } from "../types";
import { fetchReferenceFx, relabelLedgerCurrency } from "../services/fx";
export function FxControls({
  ledger,
  onSave,
  onRelabel,
  showThb,
  onShowThb,
}: {
  ledger: InvestmentLedger;
  onSave: (l: InvestmentLedger) => boolean;
  onRelabel: (l: InvestmentLedger, to: string) => boolean;
  showThb: boolean;
  onShowThb: (show: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [from, setFrom] = useState(
      ledger.entries.find((e) => e.currency !== "USD")?.currency ?? "THB",
    ),
    [to, setTo] = useState("USD");
  const controller = useRef<AbortController | null>(null);
  async function refresh() {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    try {
      const referenceFx = await fetchReferenceFx(request.signal);
      if (!request.signal.aborted) onSave({ ...ledger, referenceFx });
    } catch {
      if (!request.signal.aborted)
        setError(tr("ดึงเรตไม่ได้ ใช้เรตที่บันทึกล่าสุดก่อน หรือกดอัปเดตอีกครั้ง"));
    } finally {
      if (controller.current === request) setBusy(false);
    }
  }
  useEffect(() => {
    const day = (iso: string) =>
      new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
    if (
      showThb &&
      (!ledger.referenceFx || day(ledger.referenceFx.fetchedAt) !== day(new Date().toISOString()))
    )
      void refresh();
    return () => controller.current?.abort();
    // Cancel pending work whenever the ledger changes so a quote cannot overwrite a newer trade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ledger, showThb]);
  const currencies = [
    ...new Set([
      ...ledger.entries.map((e) => e.currency),
      ...ledger.assets.map((a) => a.currency),
      ...Object.keys(ledger.openingCash ?? {}),
    ]),
  ];
  return (
    <section className="invest-fx-controls">
      <div>
        <label className="account-checkbox">
          <input type="checkbox" checked={showThb} onChange={(e) => onShowThb(e.target.checked)} />
          {tr("แสดง THB เสริมใต้ยอด USD")}
        </label>
        {showThb && (
          <p>
            {ledger.referenceFx ? (
              <>
                {"1 USD = " +
                  ledger.referenceFx.usdThb.toLocaleString("en-US", { maximumFractionDigits: 6 }) +
                  " THB · " +
                  ledger.referenceFx.date +
                  " · "}
                <a href="https://frankfurter.dev/" target="_blank" rel="noreferrer">
                  {ledger.referenceFx.source}
                </a>
              </>
            ) : (
              tr("กำลังรอเรตอ้างอิง USD/THB")
            )}
          </p>
        )}
        {showThb && (
          <small>
            {tr(
              "THB ใช้เรตอ้างอิงเดียวสำหรับแสดงผล ไม่ใช่กำไร FX จริง เงินต้นและกำไรซื้อขายคำนวณในสกุลต้นฉบับ",
            )}
          </small>
        )}
      </div>
      {showThb && (
        <button className="button secondary" disabled={busy} onClick={() => void refresh()}>
          {tr(busy ? "กำลังอัปเดตเรต…" : "อัปเดตเรตอ้างอิง")}
        </button>
      )}
      {error && <p role="status">{error}</p>}
      {currencies.some((c) => c !== "USD") && (
        <details>
          <summary>{tr("แก้สกุลเงินที่เคยเลือกตอนนำเข้า")}</summary>
          <p>
            {tr(
              "ใช้เมื่อป้ายสกุลเงินเดิมผิดเท่านั้น ตัวเลขซื้อขายจะไม่ถูกคูณหรือหาร และรายการเดิมยังอยู่ครบ",
            )}
          </p>
          <div className="invest-fx-relabel">
            <label>
              {tr("จาก")}
              <select value={from} onChange={(e) => setFrom(e.target.value)}>
                {currencies.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              {tr("เป็น")}
              <select value={to} onChange={(e) => setTo(e.target.value)}>
                {["USD", "THB", "EUR", "HKD", "JPY"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <span>
              {ledger.entries.filter((e) => e.currency === from).length}
              {" " + tr("รายการ")}
            </span>
            <button
              className="button secondary"
              disabled={from === to || currencies.includes(to)}
              onClick={() => {
                try {
                  const next = relabelLedgerCurrency(ledger, from, to);
                  if (onRelabel(next, to)) {
                    setFrom(to);
                    setError("");
                  }
                } catch {
                  setError(
                    tr("สกุลปลายทางมีข้อมูลอยู่แล้ว จึงยังไม่เปลี่ยนเพื่อป้องกันการรวมประวัติผิด"),
                  );
                }
              }}
            >
              {tr("ยืนยันแก้ป้ายสกุลเงิน")}
            </button>
          </div>
          <p className="footnote">
            {tr(
              "หาก CSV เป็นราคา USD ให้เก็บต้นฉบับเป็น USD แล้วใช้เรตด้านบนแปลงแสดง THB ไม่เปลี่ยนราคาซื้อขายเป็นบาทโดยไม่แปลงตัวเลข",
            )}
          </p>
        </details>
      )}
    </section>
  );
}

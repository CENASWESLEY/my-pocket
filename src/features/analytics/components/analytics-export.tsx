"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Icon } from "@/components/ui/icon";
import { PeriodSelector } from "@/features/dashboard/components/period-selector";
import { useCategories } from "@/features/finance/components/category-provider";
import type { Period, Transaction } from "@/features/finance/types";
import { analyticsReport, reportPeriodLabel } from "../services/report";
import { tr } from "@/lib/i18n";

export function AnalyticsExport({
  transactions,
  period,
  hidden,
}: {
  transactions: Transaction[];
  period: Period;
  hidden: boolean;
}) {
  const catalog = useCategories();
  const [open, setOpen] = useState(false),
    [scope, setScope] = useState(period);
  const [includeTransactions, setIncludeTransactions] = useState(true);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const report = open ? analyticsReport(transactions, scope, catalog) : null;
  async function download() {
    if (!report || busy || !report.transactions.length) return;
    setBusy(true);
    setMessage("");
    try {
      const { exportAnalyticsPdf } = await import("../services/report-pdf");
      await exportAnalyticsPdf(report, catalog, { includeTransactions, hidden });
      setMessage(tr("สร้างไฟล์ PDF แล้ว"));
    } catch {
      setMessage(tr("สร้าง PDF ไม่สำเร็จ กรุณาลองอีกครั้ง"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="analytics-export-bar">
        <p>
          {tr("รายงานพร้อมกราฟ")} · {reportPeriodLabel(period)}
        </p>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            setScope({ ...period });
            setOpen(true);
            setMessage("");
          }}
        >
          <Icon name="download" size={17} />
          {tr("Export PDF")}
        </button>
      </div>
      {open && report && (
        <Modal
          title={tr("ส่งออกรายงาน PDF")}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
          wide
        >
          <div className="analytics-export-options" aria-busy={busy}>
            <p>{tr("เลือกช่วงเวลาที่ต้องการส่งออก พร้อมสรุปยอดและกราฟ")}</p>
            <fieldset disabled={busy}>
              <legend className="sr-only">{tr("ช่วงเวลาของรายงาน")}</legend>
              <PeriodSelector
                period={scope}
                dates={transactions.map((t) => t.date)}
                count={report.transactions.length}
                onChange={(next) => {
                  setScope(next);
                  setMessage("");
                }}
              />
              <label className="analytics-export-checkbox">
                <input
                  type="checkbox"
                  checked={includeTransactions}
                  onChange={(e) => setIncludeTransactions(e.target.checked)}
                />
                {tr("แนบรายการธุรกรรมทั้งหมดในช่วงที่เลือก")}
              </label>
            </fieldset>
            <p className="source-note">
              {tr("PDF มีสรุปเงินเข้าออก กราฟตามช่วงเวลา เงินเหลือสะสม และหมวดหมู่รายการเสริม")}
            </p>
            {hidden && (
              <p className="source-note">{tr("โหมดซ่อนจำนวนเงินเปิดอยู่ PDF จะซ่อนยอดเงินด้วย")}</p>
            )}
            {!report.transactions.length && (
              <p className="source-note">{tr("ไม่มีรายการในช่วงที่เลือก")}</p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                {tr("ปิดหน้าต่าง")}
              </button>
              <button
                type="button"
                className="button primary"
                disabled={busy || !report.transactions.length}
                onClick={download}
              >
                <Icon name="download" size={17} />
                {tr(busy ? "กำลังสร้าง PDF…" : "ดาวน์โหลด PDF")}
              </button>
            </div>
            {message && <p role="status">{message}</p>}
            <small className="source-note">
              {tr("สร้าง PDF บนอุปกรณ์นี้ ไม่ส่งธุรกรรมไปยังเซิร์ฟเวอร์")}
            </small>
          </div>
        </Modal>
      )}
    </>
  );
}

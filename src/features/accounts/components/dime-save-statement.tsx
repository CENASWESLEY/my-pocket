"use client";
import { useRef, useState } from "react";
import { tr, yearOffset } from "@/lib/i18n";
import { money } from "@/lib/format";
import type { FinanceState, FinancialAccount } from "@/features/finance/types";
import { isFinancialAccount } from "../services/accounts";
import {
  isDimeSaveLedger,
  mergeSaveLedger,
  readKkpPdf,
  type DimeSaveLedger,
} from "../services/kkp";
import { Modal } from "@/components/ui/modal";
import { createEmptyState } from "@/features/finance/data/demo";
import { DatedStatement } from "@/features/transactions/components/dated-statement";
import { LEDGER_COLUMNS, ledgerRow } from "@/features/transactions/components/ledger-presentation";
export function DimeSaveStatement({
  state,
  hidden,
  onSave,
}: {
  state: FinanceState;
  hidden: boolean;
  onSave: (s: FinanceState) => boolean;
}) {
  const pdf = useRef<HTMLInputElement>(null),
    json = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [year, setYear] = useState("all"),
    [stage, setStage] = useState<{ ledger: DimeSaveLedger; accounts: FinancialAccount[] } | null>(
      null,
    );
  const ledger = state.dimeSave,
    latest = [...(ledger?.statements ?? [])]
      .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
      .at(-1),
    years = [...new Set(ledger?.records.map((r) => r.date.slice(0, 4)) ?? [])].sort().reverse(),
    rows = (ledger?.records ?? [])
      .filter((r) => year === "all" || r.date.startsWith(year))
      .slice()
      .reverse();
  async function read(file: File | undefined, isJson = false) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error(tr("ไฟล์ใหญ่เกิน 10 MB"));
      if (isJson) {
        const p = JSON.parse(await file.text());
        if (
          p.type !== "markpocket-dime-accounts-v1" ||
          !isDimeSaveLedger(p.dimeSave) ||
          !Array.isArray(p.accounts) ||
          !p.accounts.every(
            (a: unknown) =>
              isFinancialAccount(a) && ["dime-main", "dime-usd", "dime-assets"].includes(a.id),
          ) ||
          new Set(p.accounts.map((a: FinancialAccount) => a.id)).size !== p.accounts.length
        )
          throw new Error(tr("ไฟล์ข้อมูลบัญชีไม่ถูกต้อง"));
        let next = ledger;
        for (const s of p.dimeSave.statements)
          next = mergeSaveLedger(next, {
            statement: s,
            records: p.dimeSave.records.filter(
              (r: { fileHash: string }) => r.fileHash === s.fileHash,
            ),
          });
        setStage({ ledger: next!, accounts: p.accounts });
      } else {
        const parsed = await readKkpPdf(file, password);
        setStage({ ledger: mergeSaveLedger(ledger, parsed), accounts: [] });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("อ่านไฟล์ไม่ได้"));
    } finally {
      setPassword("");
      setBusy(false);
      if (pdf.current) pdf.current.value = "";
      if (json.current) json.current.value = "";
    }
  }
  function commit() {
    if (!stage) return;
    const base =
      state.mode === "demo"
        ? {
            ...createEmptyState(),
            categories: state.categories,
            categoryHierarchyVersion: state.categoryHierarchyVersion,
            deletedCategories: state.deletedCategories,
            investmentLedger: state.investmentLedger,
          }
        : state;
    const accounts = new Map((base.accounts ?? []).map((a) => [a.id, a]));
    stage.accounts.forEach((a) =>
      accounts.set(a.id, {
        ...accounts.get(a.id),
        ...a,
        entries: a.entries ?? accounts.get(a.id)?.entries,
      }),
    );
    if (onSave({ ...base, dimeSave: stage.ledger, accounts: [...accounts.values()] }))
      setStage(null);
  }
  return (
    <section className="panel dime-save-statement">
      <div className="panel-heading">
        <div>
          <h2>{tr("Statement บัญชี Dime Save")}</h2>
          <p>{tr("รายการรับ–โอนจาก KKP PDF · เงินบาท · ไม่เพิ่มรายการฝากหรือกำไรในสมุดหุ้นซ้ำ")}</p>
        </div>
        <span className="subtle-badge">
          {latest ? `${latest.periodStart} — ${latest.periodEnd}` : tr("ยังไม่มีไฟล์ KKP")}
        </span>
      </div>
      <div className="save-import-controls">
        <label>
          {tr("รหัสเปิด PDF (ไม่บันทึก)")}
          <input
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button className="button primary" disabled={busy} onClick={() => pdf.current?.click()}>
          {tr(busy ? "กำลังอ่าน PDF…" : "อัปโหลด KKP PDF")}
        </button>
        <button className="button secondary" disabled={busy} onClick={() => json.current?.click()}>
          {tr("นำเข้าข้อมูลบัญชีที่เตรียมไว้")}
        </button>
        <input
          ref={pdf}
          className="sr-only"
          aria-label={tr("ไฟล์ Dime Save PDF")}
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => void read(e.target.files?.[0])}
        />
        <input
          ref={json}
          className="sr-only"
          aria-label={tr("ไฟล์ข้อมูลบัญชี Dime JSON")}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void read(e.target.files?.[0], true)}
        />
      </div>
      <p className="footnote save-privacy">
        {tr(
          "อ่านไฟล์ในเบราว์เซอร์ ไม่เก็บรหัสผ่านหรือ PDF เก็บเฉพาะรายการและหลักฐานยอดที่ตรวจแล้ว",
        )}
      </p>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {latest && (
        <>
          <div className="account-flow-totals">
            <span>
              {tr("ยอดยกมา")}
              <strong>{money(latest.openingBalance, hidden, true)}</strong>
            </span>
            <span>
              {tr("รับเข้าตามไฟล์")}
              <strong className="positive">{money(latest.credit, hidden, true)}</strong>
            </span>
            <span>
              {tr("จ่ายออกตามไฟล์")}
              <strong className="negative">{money(latest.debit, hidden, true)}</strong>
            </span>
            <span>
              {tr("ยอดปิดตาม PDF")}
              <strong>{money(latest.closingBalance, hidden, true)}</strong>
            </span>
          </div>
          <p className="footnote">
            {tr(
              "ยอดรับและจ่ายเป็นกระแสเงินสดสะสม รวมเงินที่โอนหมุนระหว่างบัญชี ไม่ใช่รายได้หรือกำไรลงทุน",
            )}
          </p>
          <label className="save-year">
            {tr("ปี")}
            <select
              aria-label={tr("ปีของรายการ Dime Save")}
              value={year}
              onChange={(e) => setYear(e.target.value)}
            >
              <option value="all">{tr("ทั้งหมด")}</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {Number(y) + yearOffset()}
                </option>
              ))}
            </select>
            <span>
              {rows.length}
              {" " + tr("รายการ")}
            </span>
          </label>
          <DatedStatement
            preferenceKey="markpocket.dime-save-view.v1"
            columns={LEDGER_COLUMNS}
            rows={rows.map((r) =>
              ledgerRow({
                id: r.id,
                date: r.date,
                title: r.description,
                subtitle: r.channel,
                detail: (
                  <>
                    {tr("ยอดคงเหลือ")} {money(r.balance, hidden, true)}
                    {r.note ? ` · ${r.note}` : ""}
                  </>
                ),
                type: tr(r.credit ? "เงินเข้า" : "เงินออก"),
                amount: (
                  <>
                    {r.credit ? "+" : "−"}
                    {money(r.credit || r.debit, hidden, true)}
                  </>
                ),
                tone: r.credit ? "positive" : "negative",
                status: tr("ตรวจแล้ว"),
                confirmed: true,
              }),
            )}
          />
        </>
      )}
      {stage && (
        <Modal title={tr("ตรวจข้อมูล Dime Save ก่อนบันทึก")} onClose={() => setStage(null)}>
          <div className="save-import-preview">
            <p>
              {tr("จำนวนรายการที่เก็บ")}
              {": " + stage.ledger.records.length}
            </p>
            <p>
              {tr("ยอดปิดตาม PDF")}
              {": " + money(stage.ledger.statements.at(-1)!.closingBalance, hidden, true)}
            </p>
            {stage.accounts
              .filter((a) => a.snapshot)
              .map((a) => (
                <p key={a.id}>
                  {a.name}
                  {": ≈ " + money(a.snapshot!.balance, hidden, true)}
                </p>
              ))}
            <p className="footnote">
              {tr(
                "รวมเข้ากับข้อมูลเดิม ตรวจไฟล์และรายการซ้ำก่อนบันทึก ไม่แทนที่รายการ SCB หรือซื้อขายหุ้น",
              )}
            </p>
            <button className="button primary" onClick={commit}>
              {tr("ยืนยันบันทึกบัญชี Dime")}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}

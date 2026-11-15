"use client";
import { tr } from "@/lib/i18n";
import { canUseCategoryKind } from "@/features/finance/services/categories";
import { useRef, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { readScbPdf } from "../services/scb";
import type { FinanceState, StatementRecord, Transaction } from "@/features/finance/types";
import { StatementReport } from "./statement-report";
/** Stage multiple local PDF statements; require exact totals and continuous account balances. */
export function ScbImport({
  state,
  onCommit,
}: {
  state: FinanceState;
  onCommit: (records: Transaction[], statements: StatementRecord[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState("");
  const [staged, setStaged] = useState<{
    records: Transaction[];
    statements: StatementRecord[];
  } | null>(null);
  /** Process files sequentially to bound memory and release each PDF worker document. */
  async function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setBusy(true);
    setError("");
    setStaged(null);
    try {
      if (files.length > 36 || files.some((file) => file.size > 10 * 1024 * 1024))
        throw new Error(tr("เลือกได้ไม่เกิน 36 ไฟล์ และแต่ละไฟล์ไม่เกิน 10 MB"));
      const records: Transaction[] = [],
        statements: StatementRecord[] = [];
      const known = new Set(
        state.mode === "personal" ? (state.statements?.map((item) => item.fileHash) ?? []) : [],
      );
      for (const [index, file] of files.entries()) {
        setProgress(tr(`กำลังอ่าน ${index + 1}/${files.length}: ${file.name}`));
        const parsed = await readScbPdf(file, password);
        if (known.has(parsed.statement.fileHash)) continue;
        known.add(parsed.statement.fileHash);
        records.push(
          ...parsed.transactions.map((item) => {
            const rule =
              state.mode === "personal"
                ? state.rules.find(
                    (candidate) =>
                      candidate.description.toLowerCase() === item.description.toLowerCase(),
                  )
                : undefined;
            return rule && canUseCategoryKind([item], rule.kind)
              ? {
                  ...item,
                  categoryId: rule.categoryId,
                  kind: rule.kind,
                  reviewed: true,
                  classificationReason: tr("ใช้กฎที่คุณยืนยันไว้"),
                }
              : item;
          }),
        );
        statements.push(parsed.statement);
      }
      const ordered = [
        ...(state.mode === "personal" ? (state.statements ?? []) : []),
        ...statements,
      ].sort((a, b) => a.periodStart.localeCompare(b.periodStart));
      for (let index = 1; index < ordered.length; index++) {
        const previous = ordered[index - 1],
          current = ordered[index];
        if (current.periodStart <= previous.periodEnd)
          throw new Error(tr("ไฟล์มีช่วงวันที่ทับกัน ต้องตรวจไฟล์ก่อนนำเข้า"));
        const nextDay = new Date(`${previous.periodEnd}T12:00:00Z`);
        nextDay.setUTCDate(nextDay.getUTCDate() + 1);
        if (nextDay.toISOString().slice(0, 10) !== current.periodStart)
          throw new Error(tr("ช่วงข้อมูลระหว่างไฟล์ไม่ต่อเนื่อง กรุณาเลือกเดือนที่ขาดให้ครบ"));
        if (previous.closingBalance !== current.openingBalance)
          throw new Error(tr("ยอดปลายเดือนกับต้นเดือนถัดไปไม่ตรง อาจเป็นคนละบัญชี"));
      }
      if (!records.length) throw new Error(tr("ไฟล์เหล่านี้มีในระบบแล้ว จึงไม่ได้เพิ่มรายการซ้ำ"));
      setStaged({ records, statements });
    } catch (reason) {
      setError(
        reason instanceof Error && reason.name === "PasswordException"
          ? tr("รหัสเปิด PDF ไม่ถูกต้อง กรุณากรอกใหม่แล้วเลือกไฟล์อีกครั้ง")
          : reason instanceof Error
            ? reason.message
            : tr("อ่าน PDF ไม่ได้ กรุณาตรวจรหัสผ่านและรูปแบบไฟล์"),
      );
    } finally {
      setBusy(false);
      setProgress("");
      setPassword("");
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div>
      <div className="pdf-notice">
        <span className="large-icon">
          <Icon name="file" size={28} />
        </span>
        <h3>{tr("นำเข้า Statement SCB หลายเดือนได้พร้อมกัน")}</h3>
        <p>
          {tr(
            "อ่านไฟล์ในเครื่อง ตรวจทุกรายการ ยอดรวม จำนวนรายการ และยอดยกมาข้ามหน้า ก่อนให้ยืนยัน",
          )}
        </p>
        <label className="password-field">
          {tr("รหัสเปิด PDF")}
          <input
            type="password"
            value={password}
            autoComplete="off"
            onChange={(event) => setPassword(event.target.value)}
            placeholder={tr("ใช้เปิดไฟล์ครั้งนี้เท่านั้น")}
          />
        </label>
        <button className="button primary" disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="upload" size={17} />
          {tr(busy ? tr("กำลังตรวจไฟล์\u2026") : tr("เลือกไฟล์ PDF ของ SCB"))}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".pdf,application/pdf"
          onChange={selectFiles}
          className="sr-only"
          aria-label={tr("เลือก Statement SCB PDF")}
        />
        <p className="footnote">{tr("ไม่เก็บรหัสผ่าน ไม่ส่ง PDF หรือธุรกรรมไปยังเซิร์ฟเวอร์")}</p>
      </div>
      {tr(progress && <p role="status">{tr(progress)}</p>)}
      {tr(
        error && (
          <p role="alert" className="error-message">
            {tr(error)}
          </p>
        ),
      )}
      {tr(
        staged && (
          <>
            <StatementReport
              statements={staged.statements}
              transactions={staged.records}
              hidden={false}
              onSelect={() => {}}
            />
            <div className="modal-actions">
              <button className="button secondary" onClick={() => setStaged(null)}>
                {tr("ยกเลิก")}
              </button>
              <button
                className="button primary"
                onClick={() => {
                  onCommit(staged.records, staged.statements);
                  setStaged(null);
                }}
              >
                {tr("ยืนยัน ")}
                {tr(staged.statements.length)}
                {tr(" ไฟล์ \u00B7 ")}
                {tr(staged.records.length)}
                {tr(" รายการ")}
              </button>
            </div>
          </>
        ),
      )}
    </div>
  );
}

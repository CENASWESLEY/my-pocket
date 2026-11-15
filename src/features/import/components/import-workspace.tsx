"use client";
import { tr } from "@/lib/i18n";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { CSV_TEMPLATE, importCsv } from "@/features/finance/services/csv";
import { downloadFile } from "@/features/finance/services/repository";
import { MAX_IMPORT_BYTES } from "@/features/finance/config";
import type {
  FinanceState,
  ImportResult,
  Transaction,
  StatementRecord,
} from "@/features/finance/types";
import { ScbImport } from "./scb-import";
import { money, shortDate } from "@/lib/format";
import { categoryCatalog } from "@/features/finance/services/categories";
/** Stage CSV records for explicit review; PDF capability stays honest until tested. */
export function ImportWorkspace({
  state,
  onImport,
  onScbImport,
}: {
  state: FinanceState;
  onImport: (transactions: Transaction[]) => void;
  onScbImport: (transactions: Transaction[], statements: StatementRecord[]) => void;
}) {
  const [tab, setTab] = useState<"csv" | "pdf">("pdf"),
    [preview, setPreview] = useState<ImportResult | null>(null),
    [filename, setFilename] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [includeDuplicates, setIncludeDuplicates] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const eligible =
    preview?.transactions.filter(
      (item) => includeDuplicates || item.fingerprint !== "possible-duplicate",
    ) ?? [];
  /** Read only a bounded, user-selected file and keep its contents on this device. */
  async function readFile(file?: File) {
    if (!file) return;
    setError("");
    setPreview(null);
    setFilename(file.name);
    setIncludeDuplicates(false);
    if (file.name.toLowerCase().endsWith(".pdf")) {
      setTab("pdf");
      setError(tr("กรุณาเลือกรหัสและไฟล์จากแท็บ SCB Statement PDF"));
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > MAX_IMPORT_BYTES) {
      setError(tr("เลือกไฟล์ CSV แบบ UTF-8 ขนาดไม่เกิน 5 MB"));
      return;
    }
    setLoading(true);
    try {
      const parsed = importCsv(
        await file.text(),
        state.mode === "personal" ? state.transactions : [],
        state.mode === "personal" ? state.rules : [],
        categoryCatalog(state),
        state.deletedCategories,
      );
      setPreview(parsed);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("อ่านไฟล์ไม่ได้ กรุณาลองใหม่"));
    } finally {
      setLoading(false);
      if (input.current) input.current.value = "";
    }
  }
  /** Handle the native file picker without retaining a stale input selection. */
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    void readFile(event.target.files?.[0]);
  }
  /** Accept an explicit drop only within the upload area. */
  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    void readFile(event.dataTransfer.files[0]);
  }
  /** Commit only a fully valid preview with fresh identifiers. */
  function commit() {
    if (!eligible.length || preview?.errors.length) return;
    onImport(
      eligible.map((item) => ({ ...item, id: crypto.randomUUID(), fingerprint: undefined })),
    );
    setPreview(null);
    setFilename("");
  }
  return (
    <div className="import-workspace">
      <div className="import-intro">
        <span className="large-icon">
          <Icon name="upload" size={28} />
        </span>
        <h2>{tr("จดน้อยลง เห็นภาพมากขึ้น")}</h2>
        <p>{tr("นำเข้ารายการ ตรวจความถูกต้อง แล้วให้ทุกตัวเลขเชื่อมถึงกัน")}</p>
      </div>
      <div className="panel import-panel">
        <div className="tabs">
          <button className={tab === "csv" ? "active" : ""} onClick={() => setTab("csv")}>
            {tr("นำเข้า CSV")}
          </button>
          <button className={tab === "pdf" ? "active" : ""} onClick={() => setTab("pdf")}>
            {tr("SCB Statement PDF ")}
            <span className="mini-badge">{tr("ตรวจยอดก่อนนำเข้า")}</span>
          </button>
        </div>
        {tr(
          tab === "csv" ? (
            <>
              <div
                className="dropzone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
              >
                <Icon name="file" size={35} />
                <h3>{tr("วางไฟล์ CSV ของคุณที่นี่")}</h3>
                <p>{tr("UTF-8 \u00B7 ไม่เกิน 5 MB \u00B7 อ่านไฟล์ภายในเบราว์เซอร์")}</p>
                <button
                  className="button primary"
                  disabled={loading}
                  onClick={() => input.current?.click()}
                >
                  <Icon name="upload" size={17} />
                  {tr(loading ? tr("กำลังอ่านไฟล์\u2026") : tr("เลือกไฟล์ CSV"))}
                </button>
                <input
                  ref={input}
                  type="file"
                  accept=".csv,text/csv,.pdf"
                  className="sr-only"
                  onChange={handleChange}
                  aria-label={tr("เลือกไฟล์นำเข้า")}
                />
              </div>
              <div className="import-template">
                <div>
                  <strong>{tr("เริ่มจากไฟล์ตัวอย่าง")}</strong>
                  <p>{tr("date, description, amount, type, category, note")}</p>
                </div>
                <button
                  className="button secondary"
                  onClick={() =>
                    downloadFile("moneta-template.csv", CSV_TEMPLATE, "text/csv;charset=utf-8")
                  }
                >
                  <Icon name="download" size={16} />
                  {tr("ดาวน์โหลด")}
                </button>
              </div>
            </>
          ) : (
            <ScbImport state={state} onCommit={onScbImport} />
          ),
        )}
        {tr(
          error && (
            <p role="alert" className="error-message">
              {tr(error)}
            </p>
          ),
        )}
      </div>
      {tr(
        state.mode === "demo" && (
          <div className="info-note">
            <Icon name="shield" size={19} />
            <p>
              {tr(
                "เมื่อยืนยันนำเข้าครั้งแรก ระบบจะเริ่มพื้นที่ข้อมูลจริงใหม่ โดยไม่รวมรายการ เป้าหมาย หรือพอร์ตตัวอย่าง",
              )}
            </p>
          </div>
        ),
      )}
      {tr(
        preview && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>{tr("ตรวจทานก่อนบันทึก")}</h2>
                <p>
                  {tr(filename)}
                  {tr(" \u00B7 ")}
                  {tr(preview.transactions.length)}
                  {tr(" รายการ \u00B7 ")}
                  {tr(preview.errors.length)}
                  {tr(" ")}
                  {tr("ข้อผิดพลาด")}
                </p>
              </div>
              <span className="subtle-badge">{tr("ยังไม่บันทึก")}</span>
            </div>
            {tr(
              preview.errors.length > 0 && (
                <div className="error-message">
                  <strong>{tr("ต้องแก้ไขทุกแถวที่ผิดก่อนนำเข้า")}</strong>
                  {tr(
                    preview.errors.slice(0, 6).map((message) => <p key={message}>{tr(message)}</p>),
                  )}
                </div>
              ),
            )}
            {tr(
              preview.duplicates > 0 && (
                <label className="checkbox-row duplicate-warning">
                  <input
                    type="checkbox"
                    checked={includeDuplicates}
                    onChange={(event) => setIncludeDuplicates(event.target.checked)}
                  />
                  <span>
                    {tr("รวม ")}
                    {tr(preview.duplicates)}
                    {tr(" รายการที่ตรงกับข้อมูลเดิม")}
                    <small>{tr("อาจเป็นรายการซ้ำ กรุณายืนยันก่อนรวมเข้าด้วยกัน")}</small>
                  </span>
                </label>
              ),
            )}
            <div className="preview-rows">
              {tr(
                eligible.slice(0, 8).map((item) => (
                  <div key={item.id}>
                    <span>{tr(shortDate(item.date))}</span>
                    <strong>{item.description}</strong>
                    <span>{tr(money(item.amount, false, true))}</span>
                  </div>
                )),
              )}
            </div>
            <div className="modal-actions">
              <button className="button secondary" onClick={() => setPreview(null)}>
                {tr("ยกเลิก")}
              </button>
              <button
                className="button primary"
                disabled={!eligible.length || preview.errors.length > 0}
                onClick={commit}
              >
                {tr("ยืนยันนำเข้า ")}
                {tr(eligible.length)}
                {tr(" รายการ")}
              </button>
            </div>
          </section>
        ),
      )}
      <div className="import-principles">
        <div>
          <Icon name="shield" />
          <strong>{tr("เก็บข้อมูลในเครื่อง")}</strong>
          <p>{tr("ไฟล์ไม่ได้ถูกอัปโหลดไปประมวลผลบนเซิร์ฟเวอร์")}</p>
        </div>
        <div>
          <Icon name="check" />
          <strong>{tr("ตรวจทานก่อนบันทึก")}</strong>
          <p>{tr("รายการผิดหรืออาจซ้ำจะแสดงให้คุณตรวจสอบ")}</p>
        </div>
        <div>
          <Icon name="edit" />
          <strong>{tr("แก้ไขได้เสมอ")}</strong>
          <p>{tr("เพิ่มโน้ตและหมวด โดยคงข้อมูลต้นฉบับไว้")}</p>
        </div>
      </div>
    </div>
  );
}

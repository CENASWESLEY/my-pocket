"use client";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { CSV_TEMPLATE, importCsv } from "@/features/finance/services/csv";
import { downloadFile } from "@/features/finance/services/repository";
import { MAX_IMPORT_BYTES } from "@/features/finance/config";
import type { FinanceState, ImportResult, Transaction } from "@/features/finance/types";
import { money, shortDate } from "@/lib/format";

/** Stage CSV records for explicit review; PDF capability stays honest until tested. */
export function ImportWorkspace({
  state,
  onImport,
}: {
  state: FinanceState;
  onImport: (transactions: Transaction[]) => void;
}) {
  const [tab, setTab] = useState<"csv" | "pdf">("csv"),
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
      setError("ยังไม่นำเข้า PDF อัตโนมัติ กรุณาส่งตัวอย่าง statement ในแชตเพื่อทดสอบรูปแบบก่อน");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > MAX_IMPORT_BYTES) {
      setError("เลือกไฟล์ CSV แบบ UTF-8 ขนาดไม่เกิน 5 MB");
      return;
    }
    setLoading(true);
    try {
      const parsed = importCsv(
        await file.text(),
        state.mode === "personal" ? state.transactions : [],
        state.mode === "personal" ? state.rules : [],
      );
      setPreview(parsed);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "อ่านไฟล์ไม่ได้ กรุณาลองใหม่");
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
        <h2>จดน้อยลง เห็นภาพมากขึ้น</h2>
        <p>นำเข้ารายการ ตรวจความถูกต้อง แล้วให้ทุกตัวเลขเชื่อมถึงกัน</p>
      </div>
      <div className="panel import-panel">
        <div className="tabs">
          <button className={tab === "csv" ? "active" : ""} onClick={() => setTab("csv")}>
            นำเข้า CSV
          </button>
          <button className={tab === "pdf" ? "active" : ""} onClick={() => setTab("pdf")}>
            SCB Statement PDF <span className="mini-badge">รอทดสอบ</span>
          </button>
        </div>
        {tab === "csv" ? (
          <>
            <div
              className="dropzone"
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
            >
              <Icon name="file" size={35} />
              <h3>วางไฟล์ CSV ของคุณที่นี่</h3>
              <p>UTF-8 · ไม่เกิน 5 MB · อ่านไฟล์ภายในเบราว์เซอร์</p>
              <button
                className="button primary"
                disabled={loading}
                onClick={() => input.current?.click()}
              >
                <Icon name="upload" size={17} />
                {loading ? "กำลังอ่านไฟล์…" : "เลือกไฟล์ CSV"}
              </button>
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv,.pdf"
                className="sr-only"
                onChange={handleChange}
                aria-label="เลือกไฟล์นำเข้า"
              />
            </div>
            <div className="import-template">
              <div>
                <strong>เริ่มจากไฟล์ตัวอย่าง</strong>
                <p>date, description, amount, type, category, note</p>
              </div>
              <button
                className="button secondary"
                onClick={() =>
                  downloadFile("moneta-template.csv", CSV_TEMPLATE, "text/csv;charset=utf-8")
                }
              >
                <Icon name="download" size={16} />
                ดาวน์โหลด
              </button>
            </div>
          </>
        ) : (
          <div className="pdf-notice">
            <span className="large-icon">
              <Icon name="file" size={30} />
            </span>
            <h3>เตรียมรองรับ statement SCB</h3>
            <p>
              ต้องทดสอบ PDF จริงหนึ่งเดือนก่อน เพื่ออ่านวัน ยอดเงิน และรายการข้ามหน้าให้ถูกต้อง
              รุ่นนี้ยังไม่แปลง PDF เป็นรายการ
            </p>
            <ol>
              <li>ขอ statement จาก SCB EASY</li>
              <li>ส่งตัวอย่าง PDF ในแชตนี้ เพื่อตรวจรูปแบบ</li>
              <li>ทดสอบยอดต้นงวด เงินเข้า–ออก และยอดปลายงวดก่อนเปิดใช้</li>
            </ol>
            <p className="source-note">
              ไม่ต้องใช้ PIN หรือรหัสเข้า SCB EASY และยังไม่มีการเชื่อมบัญชีอัตโนมัติ
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="error-message">
            {error}
          </p>
        )}
      </div>
      {state.mode === "demo" && (
        <div className="info-note">
          <Icon name="shield" size={19} />
          <p>
            เมื่อยืนยันนำเข้าครั้งแรก ระบบจะเริ่มพื้นที่ข้อมูลจริงใหม่ โดยไม่รวมรายการ เป้าหมาย
            หรือพอร์ตตัวอย่าง
          </p>
        </div>
      )}
      {preview && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>ตรวจทานก่อนบันทึก</h2>
              <p>
                {filename} · {preview.transactions.length} รายการ · {preview.errors.length}{" "}
                ข้อผิดพลาด
              </p>
            </div>
            <span className="subtle-badge">ยังไม่บันทึก</span>
          </div>
          {preview.errors.length > 0 && (
            <div className="error-message">
              <strong>ต้องแก้ไขทุกแถวที่ผิดก่อนนำเข้า</strong>
              {preview.errors.slice(0, 6).map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          )}
          {preview.duplicates > 0 && (
            <label className="checkbox-row duplicate-warning">
              <input
                type="checkbox"
                checked={includeDuplicates}
                onChange={(event) => setIncludeDuplicates(event.target.checked)}
              />
              <span>
                รวม {preview.duplicates} รายการที่ตรงกับข้อมูลเดิม
                <small>อาจเป็นรายการซ้ำ กรุณายืนยันก่อนรวมเข้าด้วยกัน</small>
              </span>
            </label>
          )}
          <div className="preview-rows">
            {eligible.slice(0, 8).map((item) => (
              <div key={item.id}>
                <span>{shortDate(item.date)}</span>
                <strong>{item.description}</strong>
                <span>{money(item.amount, false, true)}</span>
              </div>
            ))}
          </div>
          <div className="modal-actions">
            <button className="button secondary" onClick={() => setPreview(null)}>
              ยกเลิก
            </button>
            <button
              className="button primary"
              disabled={!eligible.length || preview.errors.length > 0}
              onClick={commit}
            >
              ยืนยันนำเข้า {eligible.length} รายการ
            </button>
          </div>
        </section>
      )}
      <div className="import-principles">
        <div>
          <Icon name="shield" />
          <strong>เก็บข้อมูลในเครื่อง</strong>
          <p>ไฟล์ไม่ได้ถูกอัปโหลดไปประมวลผลบนเซิร์ฟเวอร์</p>
        </div>
        <div>
          <Icon name="check" />
          <strong>ตรวจทานก่อนบันทึก</strong>
          <p>รายการผิดหรืออาจซ้ำจะแสดงให้คุณตรวจสอบ</p>
        </div>
        <div>
          <Icon name="edit" />
          <strong>แก้ไขได้เสมอ</strong>
          <p>เพิ่มโน้ตและหมวด โดยคงข้อมูลต้นฉบับไว้</p>
        </div>
      </div>
    </div>
  );
}

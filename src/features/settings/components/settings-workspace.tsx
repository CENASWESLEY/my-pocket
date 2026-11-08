"use client";
import { useRef, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { createDemoState, createEmptyState } from "@/features/finance/data/demo";
import { exportCsv } from "@/features/finance/services/csv";
import { downloadFile, isFinanceState } from "@/features/finance/services/repository";
import type { FinanceState } from "@/features/finance/types";
import { parseBaht } from "@/lib/format";

/** Manage portable backups and explicit, confirmed workspace replacement. */
export function SettingsWorkspace({
  state,
  onReplace,
}: {
  state: FinanceState;
  onReplace: (state: FinanceState) => boolean;
}) {
  const [pending, setPending] = useState<{ state: FinanceState; title: string } | null>(null),
    [error, setError] = useState(""),
    [opening, setOpening] = useState(String(state.openingBalance / 100)),
    [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);

  /** Validate a local backup completely before requesting a destructive replacement. */
  async function restore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > 10 * 1024 * 1024) {
      setError("ไฟล์สำรองต้องมีขนาดไม่เกิน 10 MB");
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isFinanceState(parsed))
        throw new Error("รูปแบบไฟล์สำรองไม่ถูกต้องหรือเป็นรุ่นที่ยังไม่รองรับ");
      setPending({ state: parsed, title: `กู้คืนข้อมูล ${parsed.transactions.length} รายการ` });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "อ่านไฟล์ไม่ได้");
    } finally {
      if (input.current) input.current.value = "";
    }
  }
  /** Save the opening cash balance independently from income and salary. */
  function saveOpening() {
    const amount = parseBaht(opening);
    if (amount === null) {
      setError("ยอดเริ่มต้นต้องเป็นจำนวนตั้งแต่ 0 และทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    if (onReplace({ ...state, openingBalance: amount })) {
      setError("");
      setNotice("บันทึกยอดเงินตั้งต้นแล้ว");
    }
  }
  /** Apply a confirmed replacement only after the browser repository accepts it. */
  function confirm() {
    if (pending && onReplace(pending.state)) {
      setOpening(String(pending.state.openingBalance / 100));
      setPending(null);
      setNotice("เปลี่ยนพื้นที่ข้อมูลเรียบร้อยแล้ว");
    }
  }

  return (
    <div className="settings-grid">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>ข้อมูลของคุณ อยู่กับคุณ</h2>
            <p>รุ่นนี้บันทึกในเบราว์เซอร์ของเครื่องนี้ ยังไม่ซิงก์ระหว่างอุปกรณ์</p>
          </div>
          <Icon name="shield" />
        </div>
        <div className="settings-row">
          <div>
            <strong>สำรองข้อมูลทั้งหมด</strong>
            <p>รวมบัญชี รายการ แผน เป้าหมาย พอร์ต และกฎจัดหมวด</p>
          </div>
          <button
            className="button secondary"
            onClick={() =>
              downloadFile("moneta-backup.json", JSON.stringify(state, null, 2), "application/json")
            }
          >
            <Icon name="download" size={16} />
            สำรอง JSON
          </button>
        </div>
        <div className="settings-row">
          <div>
            <strong>ส่งออกรายการ</strong>
            <p>เปิดต่อใน Excel หรือใช้วิเคราะห์ด้วยตัวเอง</p>
          </div>
          <button
            className="button secondary"
            onClick={() =>
              downloadFile(
                "moneta-transactions.csv",
                exportCsv(state.transactions),
                "text/csv;charset=utf-8",
              )
            }
          >
            <Icon name="download" size={16} />
            ส่งออก CSV
          </button>
        </div>
        <div className="settings-row">
          <div>
            <strong>กู้คืนจากไฟล์สำรอง</strong>
            <p>จะแสดงจำนวนรายการก่อนให้ยืนยันแทนที่ข้อมูล</p>
          </div>
          <button className="button secondary" onClick={() => input.current?.click()}>
            <Icon name="upload" size={16} />
            เลือกไฟล์ JSON
          </button>
          <input
            className="sr-only"
            type="file"
            accept=".json,application/json"
            ref={input}
            onChange={restore}
            aria-label="ไฟล์สำรองข้อมูล"
          />
        </div>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>ยอดเงินตั้งต้น</h2>
            <p>ยอดเงินสดก่อนรายการแรก ใช้คำนวณกราฟสะสม</p>
          </div>
        </div>
        <div className="inline-form">
          <label>
            จำนวนเงิน (บาท)
            <input
              inputMode="decimal"
              value={opening}
              onChange={(event) => {
                setOpening(event.target.value);
                setError("");
              }}
            />
          </label>
          <button className="button primary" onClick={saveOpening}>
            บันทึกยอดตั้งต้น
          </button>
        </div>
        <p className="footnote">
          บัญชีโอนภายในจะหักล้างกันในมุมมองรวม ไม่เพิ่มหรือลดความมั่งคั่งจากการย้ายเงิน
        </p>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>กฎจัดหมวดที่จำไว้</h2>
            <p>เปลี่ยนหรือสร้างกฎได้จากหน้าแก้ไขรายการ</p>
          </div>
          <span className="subtle-badge">{state.rules.length} กฎ</span>
        </div>
        {state.rules.length ? (
          state.rules.map((rule) => (
            <div className="settings-row" key={rule.description}>
              <div>
                <strong>{rule.description}</strong>
                <p>ใช้กับการนำเข้าใหม่ที่ชื่อรายการตรงกัน</p>
              </div>
              <button
                className="text-button"
                onClick={() =>
                  onReplace({
                    ...state,
                    rules: state.rules.filter((item) => item.description !== rule.description),
                  })
                }
              >
                ลบกฎ
              </button>
            </div>
          ))
        ) : (
          <p className="muted">ยังไม่มีกฎ ลองแก้หมวดรายการแล้วเลือก “จำหมวด”</p>
        )}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>พื้นที่ข้อมูล</h2>
            <p>
              {state.mode === "demo" ? "กำลังใช้ข้อมูลตัวอย่าง" : "กำลังใช้ข้อมูลส่วนตัว"} ·{" "}
              {state.transactions.length} รายการ
            </p>
          </div>
        </div>
        <div className="settings-row">
          <div>
            <strong>เริ่มพื้นที่ข้อมูลจริง</strong>
            <p>เริ่มใหม่ด้วยรายการ เป้าหมาย และพอร์ตว่าง</p>
          </div>
          <button
            className="button secondary"
            onClick={() =>
              setPending({ state: createEmptyState(), title: "เริ่มพื้นที่ข้อมูลจริงใหม่" })
            }
          >
            เริ่มข้อมูลของฉัน
          </button>
        </div>
        <div className="settings-row">
          <div>
            <strong>กลับไปลองข้อมูลตัวอย่าง</strong>
            <p>แทนที่ข้อมูลปัจจุบันด้วยชุดตัวอย่างเริ่มต้น</p>
          </div>
          <button
            className="text-button"
            onClick={() =>
              setPending({ state: createDemoState(), title: "แทนที่ด้วยข้อมูลตัวอย่าง" })
            }
          >
            คืนค่าตัวอย่าง
          </button>
        </div>
      </section>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="success-message">
          {notice}
        </p>
      )}
      {pending && (
        <Modal title={pending.title} onClose={() => setPending(null)}>
          <p>
            การยืนยันจะแทนที่ข้อมูลปัจจุบัน {state.transactions.length} รายการ รวมถึงแผน เป้าหมาย
            พอร์ต และกฎจัดหมวด
          </p>
          <p className="muted">คุณสามารถสำรองข้อมูลก่อน แล้วกลับมายืนยันอีกครั้ง</p>
          <div className="modal-actions">
            <button
              className="button secondary"
              onClick={() =>
                downloadFile(
                  "moneta-before-replace.json",
                  JSON.stringify(state, null, 2),
                  "application/json",
                )
              }
            >
              สำรองข้อมูลเดิม
            </button>
            <button className="button primary" onClick={confirm}>
              ยืนยันแทนที่ข้อมูล
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

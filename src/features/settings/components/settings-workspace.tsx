"use client";
import { tr } from "@/lib/i18n";
import { useRef, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { createDemoState, createEmptyState } from "@/features/finance/data/demo";
import { exportCsv } from "@/features/finance/services/csv";
import { downloadFile, isFinanceState } from "@/features/finance/services/repository";
import type { FinanceState } from "@/features/finance/types";
import { parseBaht } from "@/lib/format";
import { CategorySettings } from "./category-settings";
import { useCategories } from "@/features/finance/components/category-provider";
import { getCategory } from "@/features/finance/config";
import { categoryLabel } from "@/features/finance/services/categories";
import { ProfileAvatar } from "@/components/ui/profile-avatar";
import { DEFAULT_PROFILE } from "../services/profile";
/** Manage portable backups and explicit, confirmed workspace replacement. */
export function SettingsWorkspace({
  state,
  onReplace,
  onEditProfile,
}: {
  state: FinanceState;
  onReplace: (state: FinanceState) => boolean;
  onEditProfile: () => void;
}) {
  const categories = useCategories();
  const [pending, setPending] = useState<{
      state: FinanceState;
      title: string;
    } | null>(null),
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
      setError(tr("ไฟล์สำรองต้องมีขนาดไม่เกิน 10 MB"));
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isFinanceState(parsed))
        throw new Error(tr("รูปแบบไฟล์สำรองไม่ถูกต้องหรือเป็นรุ่นที่ยังไม่รองรับ"));
      setPending({ state: parsed, title: tr(`กู้คืนข้อมูล ${parsed.transactions.length} รายการ`) });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("อ่านไฟล์ไม่ได้"));
    } finally {
      if (input.current) input.current.value = "";
    }
  }
  /** Save the opening cash balance independently from income and salary. */
  function saveOpening() {
    const amount = parseBaht(opening);
    if (amount === null) {
      setError(tr("ยอดเริ่มต้นต้องเป็นจำนวนตั้งแต่ 0 และทศนิยมไม่เกิน 2 ตำแหน่ง"));
      return;
    }
    if (onReplace({ ...state, openingBalance: amount })) {
      setError("");
      setNotice(tr("บันทึกยอดเงินตั้งต้นแล้ว"));
    }
  }
  /** Apply a confirmed replacement only after the browser repository accepts it. */
  function confirm() {
    if (pending && onReplace(pending.state)) {
      setOpening(String(pending.state.openingBalance / 100));
      setPending(null);
      setNotice(tr("เปลี่ยนพื้นที่ข้อมูลเรียบร้อยแล้ว"));
    }
  }
  return (
    <div className="settings-grid">
      <section className="panel profile-settings">
        <div className="panel-heading">
          <div>
            <h2>{tr("โปรไฟล์ของฉัน")}</h2>
            <p>{tr("ชื่อและรูปบันทึกในเบราว์เซอร์นี้ และรวมอยู่ในไฟล์สำรอง JSON")}</p>
          </div>
        </div>
        <div className="settings-row">
          <div className="profile-settings-summary">
            <ProfileAvatar profile={state.profile} />
            <strong>{state.profile?.name ?? DEFAULT_PROFILE.name}</strong>
          </div>
          <button className="button secondary" onClick={onEditProfile}>
            <Icon name="edit" size={17} />
            {tr("แก้ไขโปรไฟล์")}
          </button>
        </div>
      </section>
      <CategorySettings state={state} onSave={onReplace} />
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{tr("ข้อมูลของคุณ อยู่กับคุณ")}</h2>
            <p>{tr("รุ่นนี้บันทึกในเบราว์เซอร์ของเครื่องนี้ ยังไม่ซิงก์ระหว่างอุปกรณ์")}</p>
          </div>
          <Icon name="shield" />
        </div>
        <div className="settings-row">
          <div>
            <strong>{tr("สำรองข้อมูลทั้งหมด")}</strong>
            <p>{tr("รวมบัญชี รายการ แผน เป้าหมาย พอร์ต และกฎจัดหมวด")}</p>
          </div>
          <button
            className="button secondary"
            onClick={() =>
              downloadFile("moneta-backup.json", JSON.stringify(state, null, 2), "application/json")
            }
          >
            <Icon name="download" size={16} />
            {tr("สำรอง JSON")}
          </button>
        </div>
        <div className="settings-row">
          <div>
            <strong>{tr("ส่งออกรายการ")}</strong>
            <p>{tr("เปิดต่อใน Excel หรือใช้วิเคราะห์ด้วยตัวเอง")}</p>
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
            {tr("ส่งออก CSV")}
          </button>
        </div>
        <div className="settings-row">
          <div>
            <strong>{tr("กู้คืนจากไฟล์สำรอง")}</strong>
            <p>{tr("จะแสดงจำนวนรายการก่อนให้ยืนยันแทนที่ข้อมูล")}</p>
          </div>
          <button className="button secondary" onClick={() => input.current?.click()}>
            <Icon name="upload" size={16} />
            {tr("เลือกไฟล์ JSON")}
          </button>
          <input
            className="sr-only"
            type="file"
            accept=".json,application/json"
            ref={input}
            onChange={restore}
            aria-label={tr("ไฟล์สำรองข้อมูล")}
          />
        </div>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{tr("ยอดเงินตั้งต้น")}</h2>
            <p>{tr("ยอดเงินสดก่อนรายการแรก ใช้คำนวณกราฟสะสม")}</p>
          </div>
        </div>
        <div className="inline-form">
          <label>
            {tr("จำนวนเงิน (บาท)")}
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
            {tr("บันทึกยอดตั้งต้น")}
          </button>
        </div>
        <p className="footnote">
          {tr("บัญชีโอนภายในจะหักล้างกันในมุมมองรวม ไม่เพิ่มหรือลดความมั่งคั่งจากการย้ายเงิน")}
        </p>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{tr("กฎจัดหมวดที่จำไว้")}</h2>
            <p>{tr("เปลี่ยนหรือสร้างกฎได้จากหน้าแก้ไขรายการ")}</p>
          </div>
          <span className="subtle-badge">
            {tr(state.rules.length)}
            {tr(" กฎ")}
          </span>
        </div>
        {tr(
          state.rules.length ? (
            state.rules.map((rule) => (
              <div className="settings-row" key={rule.description}>
                <div>
                  <strong>{tr(rule.description)}</strong>
                  <p>{categoryLabel(getCategory(rule.categoryId, categories))}</p>
                  <p>{tr("ใช้กับการนำเข้าใหม่ที่ชื่อรายการตรงกัน")}</p>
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
                  {tr("ลบกฎ")}
                </button>
              </div>
            ))
          ) : (
            <p className="muted">{tr("ยังไม่มีกฎ ลองแก้หมวดรายการแล้วเลือก \u201Cจำหมวด\u201D")}</p>
          ),
        )}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{tr("พื้นที่ข้อมูล")}</h2>
            <p>
              {tr(
                state.mode === "demo" ? tr("กำลังใช้ข้อมูลตัวอย่าง") : tr("กำลังใช้ข้อมูลส่วนตัว"),
              )}
              {tr(" \u00B7")}
              {tr(" ")}
              {tr(state.transactions.length)}
              {tr(" รายการ")}
            </p>
          </div>
        </div>
        <div className="settings-row">
          <div>
            <strong>{tr("เริ่มพื้นที่ข้อมูลจริง")}</strong>
            <p>{tr("เริ่มใหม่ด้วยรายการ เป้าหมาย และพอร์ตว่าง")}</p>
          </div>
          <button
            className="button secondary"
            onClick={() =>
              setPending({ state: createEmptyState(), title: tr("เริ่มพื้นที่ข้อมูลจริงใหม่") })
            }
          >
            {tr("เริ่มข้อมูลของฉัน")}
          </button>
        </div>
        <div className="settings-row">
          <div>
            <strong>{tr("กลับไปลองข้อมูลตัวอย่าง")}</strong>
            <p>{tr("แทนที่ข้อมูลปัจจุบันด้วยชุดตัวอย่างเริ่มต้น")}</p>
          </div>
          <button
            className="text-button"
            onClick={() =>
              setPending({ state: createDemoState(), title: tr("แทนที่ด้วยข้อมูลตัวอย่าง") })
            }
          >
            {tr("คืนค่าตัวอย่าง")}
          </button>
        </div>
      </section>
      {tr(
        error && (
          <p role="alert" className="error-message">
            {tr(error)}
          </p>
        ),
      )}
      {tr(
        notice && (
          <p role="status" className="success-message">
            {tr(notice)}
          </p>
        ),
      )}
      {tr(
        pending && (
          <Modal title={tr(pending.title)} onClose={() => setPending(null)}>
            <p>
              {tr("การยืนยันจะแทนที่ข้อมูลปัจจุบัน ")}
              {tr(state.transactions.length)}
              {tr(" รายการ รวมถึงแผน เป้าหมาย พอร์ต และกฎจัดหมวด")}
            </p>
            <p className="muted">{tr("คุณสามารถสำรองข้อมูลก่อน แล้วกลับมายืนยันอีกครั้ง")}</p>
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
                {tr("สำรองข้อมูลเดิม")}
              </button>
              <button className="button primary" onClick={confirm}>
                {tr("ยืนยันแทนที่ข้อมูล")}
              </button>
            </div>
          </Modal>
        ),
      )}
    </div>
  );
}

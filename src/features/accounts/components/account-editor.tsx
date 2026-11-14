"use client";
import { tr } from "@/lib/i18n";
import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import type { AccountSnapshot, FinancialAccount } from "@/features/finance/types";
import { isFinancialAccount, todayInBangkok } from "../services/accounts";
import { parseBaht } from "@/lib/format";
/** Edit private metadata and dated valuations without creating bank transactions. */
export function AccountEditor({
  account,
  statementManaged,
  onSave,
  onClose,
}: {
  account: FinancialAccount;
  statementManaged: boolean;
  onSave: (account: FinancialAccount) => boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(account.name);
  const [number, setNumber] = useState(account.number);
  const [balance, setBalance] = useState(
    account.snapshot ? String(account.snapshot.balance / 100) : "",
  );
  const [asOf, setAsOf] = useState(account.snapshot?.asOf ?? todayInBangkok());
  const [estimated, setEstimated] = useState(account.snapshot?.estimated ?? true);
  const [cash, setCash] = useState(
    account.snapshot?.cash !== undefined ? String(account.snapshot.cash / 100) : "",
  );
  const [assets, setAssets] = useState(
    account.snapshot?.assets !== undefined ? String(account.snapshot.assets / 100) : "",
  );
  const [error, setError] = useState("");
  /** Require an exact breakdown when supplied, preserving the dialog on storage failure. */
  function submit(event: FormEvent) {
    event.preventDefault();
    let snapshot: AccountSnapshot | undefined = account.snapshot;
    if (!statementManaged) {
      const amount = parseBaht(balance);
      if (amount === null) {
        setError(tr("ระบุยอดตั้งแต่ 0 บาท และทศนิยมไม่เกิน 2 ตำแหน่ง"));
        return;
      }
      snapshot = { balance: amount, asOf, estimated };
      if (account.provider === "dime" && (cash.trim() || assets.trim())) {
        const cashAmount = parseBaht(cash),
          assetAmount = parseBaht(assets);
        if (cashAmount === null || assetAmount === null || cashAmount + assetAmount !== amount) {
          setError(tr("กรอกเงินสดและสินทรัพย์ให้ครบ โดยผลรวมต้องเท่ากับมูลค่ารวมบัญชี"));
          return;
        }
        snapshot.cash = cashAmount;
        snapshot.assets = assetAmount;
      }
    }
    const next = {
      ...account,
      name: name.trim(),
      number: number.trim(),
      snapshot,
      entries: statementManaged
        ? account.entries
        : account.entries?.map((e) => ({ ...e, includedInSnapshot: true })),
    };
    if (!isFinancialAccount(next)) {
      setError(tr("ตรวจชื่อ เลขบัญชี และวันที่ให้ถูกต้อง เลขบัญชีใช้ตัวเลข เว้นวรรค หรือขีดได้"));
      return;
    }
    if (onSave(next)) onClose();
    else setError(tr("บันทึกไม่ได้ กรุณาตรวจพื้นที่จัดเก็บหรือสำรองข้อมูลก่อนลองใหม่"));
  }
  return (
    <Modal title={tr("แก้ไขบัญชี") + " " + account.name} onClose={onClose}>
      <form className="form-grid account-form" onSubmit={submit} onChange={() => setError("")}>
        <label className="full">
          {tr("ชื่อบัญชี")}
          <input
            autoFocus
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="full">
          {tr("เลขบัญชี")}
          <input
            inputMode="numeric"
            maxLength={32}
            autoComplete="off"
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            placeholder={tr("ไม่บังคับ")}
          />
          <small className="muted">{tr("หน้าบัตรจะปิดเลขบัญชีบางส่วนเสมอ")}</small>
        </label>
        {tr(
          statementManaged ? (
            <p className="account-form-note full">
              {tr(
                "ยอด SCB ใช้ยอดปิดจาก statement ล่าสุด หากต้องการอัปเดตยอด ให้นำเข้าไฟล์ใหม่ ชื่อและเลขบัญชีแก้ได้ที่นี่",
              )}
            </p>
          ) : (
            <>
              <label>
                {tr("มูลค่ารวมบัญชี (บาท)")}
                <input
                  required
                  inputMode="decimal"
                  value={balance}
                  onChange={(event) => setBalance(event.target.value)}
                  placeholder={tr("0.00")}
                />
              </label>
              <label>
                {tr("ยอด ณ วันที่")}
                <input
                  required
                  type="date"
                  value={asOf}
                  onChange={(event) => setAsOf(event.target.value)}
                />
              </label>
              <label className="account-checkbox full">
                <input
                  type="checkbox"
                  checked={estimated}
                  onChange={(event) => setEstimated(event.target.checked)}
                />
                {tr("ยอดนี้เป็นค่าประมาณ")}
              </label>
              {tr(
                account.provider === "dime" && !account.purpose && (
                  <fieldset className="account-breakdown-fields full">
                    <legend>{tr("แยกเงินสดและสินทรัพย์ (ไม่บังคับ)")}</legend>
                    <div className="form-grid">
                      <label>
                        {tr("เงินสดใน Dime (บาท)")}
                        <input
                          inputMode="decimal"
                          value={cash}
                          onChange={(event) => setCash(event.target.value)}
                          placeholder={tr("ยังไม่ทราบ")}
                        />
                      </label>
                      <label>
                        {tr("มูลค่าสินทรัพย์ (บาท)")}
                        <input
                          inputMode="decimal"
                          value={assets}
                          onChange={(event) => setAssets(event.target.value)}
                          placeholder={tr("ยังไม่ทราบ")}
                        />
                      </label>
                    </div>
                    <small className="muted">
                      {tr("ถ้าระบุ ต้องกรอกทั้งคู่และรวมกันเท่ากับมูลค่ารวมบัญชี")}
                    </small>
                  </fieldset>
                ),
              )}
              <p className="account-form-note full">
                {tr("การอัปเดตยอดนี้ไม่เพิ่มธุรกรรม และไม่แก้รายการรายรับรายจ่ายเดิม")}
              </p>
            </>
          ),
        )}
        {tr(
          error && (
            <p className="error-message full" role="alert">
              {tr(error)}
            </p>
          ),
        )}
        <div className="modal-actions full">
          <button className="button secondary" type="button" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button className="button primary">{tr("บันทึกบัญชี")}</button>
        </div>
      </form>
    </Modal>
  );
}

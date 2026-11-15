"use client";
import { tr } from "@/lib/i18n";
import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { CATEGORIES, KIND_LABELS } from "@/features/finance/config";
import type { Transaction, TransactionKind } from "@/features/finance/types";
import { money, parseBaht } from "@/lib/format";
import { validIsoDate } from "@/features/finance/services/csv";
import { Icon } from "@/components/ui/icon";
import { cashDelta } from "@/features/finance/services/calculations";
/** Edit a transaction with exact money validation, original-source visibility, and rule opt-in. */
export function TransactionEditor({
  transaction,
  onSave,
  onClose,
  onDelete,
}: {
  transaction: Transaction;
  onSave: (transaction: Transaction, remember: boolean) => void;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState(transaction);
  const [amount, setAmount] = useState((transaction.amount / 100).toFixed(2));
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  /** Validate user changes while retaining the first imported date, amount, and description. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const satang = parseBaht(amount);
    if (!draft.description.trim() || !validIsoDate(draft.date) || satang === null || satang <= 0) {
      setError(tr("กรุณากรอกรายละเอียด วันที่ และยอดเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)"));
      return;
    }
    onSave(
      {
        ...draft,
        description: draft.description.trim(),
        amount: satang,
        reviewed: true,
        original: transaction.original ?? {
          date: transaction.date,
          description: transaction.description,
          amount: transaction.amount,
        },
        updatedAt: new Date().toISOString(),
      },
      remember,
    );
  }
  return (
    <Modal title={tr("แก้ไขรายการ")} onClose={onClose}>
      {tr(
        transaction.bank && (
          <p className="source-note">
            {tr(transaction.bank.fileName)}
            {tr(" \u00B7 หน้า ")}
            {tr(transaction.bank.page)}
            {tr(" \u00B7 ")}
            {tr(transaction.bank.time)}
            {tr(" \u00B7 ยอดคงเหลือตามธนาคาร ")}
            {tr(money(transaction.bank.balance, false, true))}
            <br />
            {tr(transaction.classificationReason)}
          </p>
        ),
      )}
      <form onSubmit={handleSubmit} className="form-grid" onChange={() => setError("")}>
        <label className="full">
          {tr("รายละเอียด")}
          <textarea
            autoFocus
            rows={3}
            value={draft.description}
            maxLength={2000}
            required
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </label>
        <label>
          {tr("วันที่")}
          <input
            type="date"
            required
            value={draft.date}
            onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          />
        </label>
        <label>
          {tr("จำนวนเงิน (บาท)")}
          <input
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={!!error}
          />
        </label>
        <label>
          {tr("ประเภท")}
          <select
            value={draft.kind}
            onChange={(event) =>
              setDraft({ ...draft, kind: event.target.value as TransactionKind })
            }
          >
            {tr(
              Object.entries(KIND_LABELS).map(([key, value]) => (
                <option key={key} value={key}>
                  {tr(value)}
                </option>
              )),
            )}
          </select>
        </label>
        <label>
          {tr("หมวดหมู่")}
          <select
            value={draft.categoryId}
            onChange={(event) => {
              const categoryId = event.target.value;
              const kind =
                categoryId === "family"
                  ? "income"
                  : categoryId === "gaming"
                    ? "expense"
                    : draft.kind;
              const direction =
                !draft.bank && (categoryId === "family" || categoryId === "gaming")
                  ? kind === "income"
                    ? "in"
                    : "out"
                  : draft.direction;
              setDraft({ ...draft, categoryId, kind, direction });
            }}
          >
            {tr(
              CATEGORIES.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                  disabled={
                    !!draft.bank &&
                    ((item.id === "family" && cashDelta(draft) < 0) ||
                      (item.id === "gaming" && cashDelta(draft) > 0))
                  }
                >
                  {tr(item.label)}
                </option>
              )),
            )}
          </select>
        </label>
        <label className="full">
          {tr("โน้ตเพิ่มเติม")}
          <textarea
            rows={3}
            value={draft.note}
            maxLength={2000}
            placeholder={tr("อยากจดอะไรเพิ่มเติม\u2026")}
            onChange={(event) => setDraft({ ...draft, note: event.target.value })}
          />
        </label>
        <label className="checkbox-row full">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          <span>
            {tr("จำหมวดและประเภทสำหรับชื่อรายการนี้ในครั้งต่อไป")}
            <small>{tr("ใช้กับการนำเข้าใหม่ ไม่เปลี่ยนรายการย้อนหลัง")}</small>
          </span>
        </label>
        <div className="source-note full">
          {tr("ต้นฉบับ: ")}
          {(transaction.original ?? transaction).description}
          {tr(" \u00B7")}
          {tr(" ")}
          {money((transaction.original ?? transaction).amount, false, true)}
          {tr(" \u00B7")}
          {tr(" ")}
          {(transaction.original ?? transaction).date}
        </div>
        {tr(
          error && (
            <p role="alert" className="error-message full">
              {tr(error)}
            </p>
          ),
        )}
        <div className="modal-actions full">
          {onDelete && (
            <button
              type="button"
              className="text-button negative transaction-delete"
              onClick={onDelete}
            >
              <Icon name="trash" size={16} />
              {tr("ลบรายการ")}
            </button>
          )}
          <button type="button" className="button secondary" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button className="button primary" type="submit">
            {tr("บันทึกการแก้ไข")}
          </button>
        </div>
        {onDelete && (
          <p className="source-note full">{tr("รายการที่ลบจะย้ายไปถังขยะ และกู้คืนได้ภายหลัง")}</p>
        )}
      </form>
    </Modal>
  );
}

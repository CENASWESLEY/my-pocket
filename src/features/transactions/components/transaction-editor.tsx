"use client";
import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { CATEGORIES, KIND_LABELS } from "@/features/finance/config";
import type { Transaction, TransactionKind } from "@/features/finance/types";
import { money, parseBaht } from "@/lib/format";
import { validIsoDate } from "@/features/finance/services/csv";

/** Edit a transaction with exact money validation, original-source visibility, and rule opt-in. */
export function TransactionEditor({
  transaction,
  onSave,
  onClose,
}: {
  transaction: Transaction;
  onSave: (transaction: Transaction, remember: boolean) => void;
  onClose: () => void;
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
      setError("กรุณากรอกรายละเอียด วันที่ และยอดเงินมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)");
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
    <Modal title="แก้ไขรายการ" onClose={onClose}>
      {transaction.bank && (
        <p className="source-note">
          {transaction.bank.fileName} · หน้า {transaction.bank.page} · {transaction.bank.time} ·
          ยอดคงเหลือตามธนาคาร {money(transaction.bank.balance, false, true)}
          <br />
          {transaction.classificationReason}
        </p>
      )}
      <form onSubmit={handleSubmit} className="form-grid" onChange={() => setError("")}>
        <label className="full">
          รายละเอียด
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
          วันที่
          <input
            type="date"
            required
            value={draft.date}
            onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          />
        </label>
        <label>
          จำนวนเงิน (บาท)
          <input
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={!!error}
          />
        </label>
        <label>
          ประเภท
          <select
            value={draft.kind}
            onChange={(event) =>
              setDraft({ ...draft, kind: event.target.value as TransactionKind })
            }
          >
            {Object.entries(KIND_LABELS).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          หมวดหมู่
          <select
            value={draft.categoryId}
            onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}
          >
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="full">
          โน้ตเพิ่มเติม
          <textarea
            rows={3}
            value={draft.note}
            maxLength={2000}
            placeholder="อยากจดอะไรเพิ่มเติม…"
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
            จำหมวดและประเภทสำหรับชื่อรายการนี้ในครั้งต่อไป
            <small>ใช้กับการนำเข้าใหม่ ไม่เปลี่ยนรายการย้อนหลัง</small>
          </span>
        </label>
        <div className="source-note full">
          ต้นฉบับ: {(transaction.original ?? transaction).description} ·{" "}
          {money((transaction.original ?? transaction).amount, false, true)} ·{" "}
          {(transaction.original ?? transaction).date}
        </div>
        {error && (
          <p role="alert" className="error-message full">
            {error}
          </p>
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="button primary" type="submit">
            บันทึกการแก้ไข
          </button>
        </div>
      </form>
    </Modal>
  );
}

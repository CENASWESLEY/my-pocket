"use client";
import { tr } from "@/lib/i18n";
import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import type { FinanceState } from "@/features/finance/types";
import { money, parseBaht } from "@/lib/format";
/** Configure the net-salary baseline and validate an exact 100-percent allocation. */
export function BudgetEditor({
  state,
  onSave,
  onClose,
}: {
  state: FinanceState;
  onSave: (state: FinanceState) => void;
  onClose: () => void;
}) {
  const [salary, setSalary] = useState(String(state.salary / 100));
  const [percentages, setPercentages] = useState(
    state.allocations.map((item) => String(item.percent)),
  );
  const [error, setError] = useState("");
  const total = percentages.reduce((sum, value) => sum + (Number(value) || 0), 0);
  /** Reject overspending plans rather than silently normalizing user choices. */
  function submit(event: FormEvent) {
    event.preventDefault();
    const amount = parseBaht(salary);
    if (
      amount === null ||
      amount <= 0 ||
      percentages.some((value) => !/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > 100) ||
      Math.abs(total - 100) > 0.001
    ) {
      setError(tr("ระบุเงินเดือนมากกว่า 0 และแบ่งสัดส่วนรวมให้ครบ 100%"));
      return;
    }
    onSave({
      ...state,
      salary: amount,
      allocations: state.allocations.map((item, index) => ({
        ...item,
        percent: Number(percentages[index]),
      })),
    });
  }
  return (
    <Modal title={tr("ปรับแผนเงินเดือน")} onClose={onClose}>
      <form className="form-grid" onSubmit={submit} onChange={() => setError("")}>
        <label className="full">
          {tr("เงินเดือนสุทธิ (บาท)")}
          <input
            autoFocus
            inputMode="decimal"
            value={salary}
            onChange={(event) => setSalary(event.target.value)}
            required
          />
        </label>
        <p className="muted full form-description">
          {tr("ใช้รายได้หลังหักภาษีและรายการหักแล้ว เปอร์เซ็นต์คำนวณจากฐานนี้ทั้งหมด")}
        </p>
        {tr(
          state.allocations.map((item, index) => (
            <label className="allocation-input full" key={item.id}>
              <span>
                <span className="color-dot" style={{ background: item.color }} />
                {tr(item.label)}
                <small>
                  {tr(
                    money(
                      Math.round(
                        ((parseBaht(salary) ?? 0) * (Number(percentages[index]) || 0)) / 100,
                      ),
                    ),
                  )}
                </small>
              </span>
              <span className="percent-input">
                <input
                  aria-label={tr(`เปอร์เซ็นต์${item.label}`)}
                  inputMode="decimal"
                  value={percentages[index]}
                  onChange={(event) =>
                    setPercentages(
                      percentages.map((value, position) =>
                        position === index ? event.target.value : value,
                      ),
                    )
                  }
                  required
                />
                {tr("%")}
              </span>
            </label>
          )),
        )}
        <div
          className={`allocation-total full ${Math.abs(total - 100) > 0.001 ? "negative" : "positive"}`}
        >
          <span>{tr("รวมการจัดสรร")}</span>
          <strong>
            {tr(total.toFixed(2).replace(/\.00$/, ""))}
            {tr("% / 100%")}
          </strong>
        </div>
        {tr(
          error && (
            <p role="alert" className="error-message full">
              {tr(error)}
            </p>
          ),
        )}
        <div className="modal-actions full">
          <button className="button secondary" type="button" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button className="button primary" type="submit">
            {tr("บันทึกแผน")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

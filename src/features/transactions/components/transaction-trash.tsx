"use client";
import { Modal } from "@/components/ui/modal";
import type { FinanceState } from "@/features/finance/types";
import { tr, yearOffset } from "@/lib/i18n";
import { money, shortDate } from "@/lib/format";

export function TransactionTrash({
  state,
  hidden,
  onRestore,
  onClose,
}: {
  state: FinanceState;
  hidden: boolean;
  onRestore: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal title={tr("ถังขยะรายการ")} onClose={onClose}>
      <p className="source-note">
        {tr("รายการในถังขยะไม่รวมในยอดและกราฟ กู้คืนเพื่อกลับมาใช้งานได้")}
      </p>
      <div className="transaction-trash-list">
        {(state.deletedTransactions ?? []).map(({ id, transaction: t }) => {
          const exists = state.transactions.some((active) => active.id === t.id);
          return (
            <article key={id}>
              <div>
                <strong>{t.source === "demo" ? tr(t.description) : t.description}</strong>
                <small>
                  {shortDate(t.date)} {Number(t.date.slice(0, 4)) + yearOffset()} ·{" "}
                  {money(t.amount, hidden, true)}
                </small>
                {t.note && <small>{t.note}</small>}
                {exists && <small>{tr("มีรายการนี้อยู่แล้ว จึงไม่กู้คืนซ้ำ")}</small>}
              </div>
              <button className="button secondary" disabled={exists} onClick={() => onRestore(id)}>
                {tr("กู้คืนรายการ")}
              </button>
            </article>
          );
        })}
      </div>
      {!state.deletedTransactions?.length && (
        <p className="empty-state">{tr("ไม่มีรายการในถังขยะ")}</p>
      )}
    </Modal>
  );
}

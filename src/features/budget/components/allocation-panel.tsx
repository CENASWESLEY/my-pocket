import { Icon } from "@/components/ui/icon";
import { allocateSalary } from "@/features/finance/services/calculations";
import type { FinanceState, Transaction } from "@/features/finance/types";
import { money, progress } from "@/lib/format";

/** Present salary targets separately from actual bank movements and reserved intentions. */
export function AllocationPanel({
  state,
  transactions,
  hidden,
  onEdit,
  detailed = false,
}: {
  state: FinanceState;
  transactions: Transaction[];
  hidden: boolean;
  onEdit: () => void;
  detailed?: boolean;
}) {
  const targets = allocateSalary(
    state.salary,
    state.allocations.map((item) => item.percent),
  );
  if (!state.salary)
    return (
      <section className="panel allocation-panel">
        <div className="panel-heading">
          <div>
            <h2>ตั้งฐานเงินเดือนก่อนวางแผน</h2>
            <p>ใช้เงินเดือนสุทธิที่คุณต้องการเป็นฐาน</p>
          </div>
          <Icon name="layers" />
        </div>
        <p className="muted">
          รายการ PAY อาจรวมโบนัสหรือ OT จึงยังไม่ใช้เป็นเงินเดือนประจำโดยอัตโนมัติ คุณตั้งเป้าลงทุน
          25% และปรับส่วนอื่นได้เอง
        </p>
        <div className="panel-footer">
          <button className="button secondary" onClick={onEdit}>
            ตั้งค่าแผนเงินเดือน
          </button>
        </div>
      </section>
    );
  return (
    <section className={`panel allocation-panel ${detailed ? "detailed" : ""}`}>
      <div className="panel-heading">
        <div>
          <h2>แผนแบ่งเงินเดือน</h2>
          <p>จากรายได้สุทธิ {money(state.salary, hidden)}</p>
        </div>
        <button className="icon-button small" aria-label="แก้ไขแผนแบ่งเงินเดือน" onClick={onEdit}>
          <Icon name="edit" size={17} />
        </button>
      </div>
      <div className="allocation-bar" role="img" aria-label="สัดส่วนแผนจัดสรรเงินเดือน">
        {state.allocations.map((item) => (
          <span key={item.id} style={{ width: `${item.percent}%`, background: item.color }} />
        ))}
      </div>
      <div className="allocation-rows">
        {state.allocations.map((item, index) => {
          const actual = transactions
            .filter(
              (transaction) =>
                item.categoryIds.includes(transaction.categoryId) && transaction.kind !== "income",
            )
            .reduce((sum, transaction) => sum + transaction.amount, 0);
          return (
            <div className="allocation-item" key={item.id}>
              <div className="allocation-row">
                <span className="allocation-label">
                  <span className="color-dot" style={{ background: item.color }} />
                  {item.label}
                </span>
                <span className="allocation-percent">{item.percent}%</span>
                <strong>{money(targets[index], hidden)}</strong>
              </div>
              {detailed && item.categoryIds.length > 0 && (
                <div className="allocation-actual">
                  <div className="progress-track">
                    <span
                      style={{
                        width: `${progress(actual, targets[index])}%`,
                        background: item.color,
                      }}
                    />
                  </div>
                  <small>
                    ทำจริง {money(actual, hidden)} / เป้า {money(targets[index], hidden)}
                    {actual > targets[index] ? " · เกินแผน" : ""}
                  </small>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="panel-footer">
        <span>ปรับให้เข้ากับชีวิตของคุณ</span>
        <button className="text-button" onClick={onEdit}>
          ปรับแผน <Icon name="right" size={15} />
        </button>
      </div>
    </section>
  );
}

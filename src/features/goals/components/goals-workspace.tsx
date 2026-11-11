"use client";
import { tr, yearOffset } from "@/lib/i18n";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import type { Goal } from "@/features/finance/types";
import { money, parseBaht, progress, shortDate } from "@/lib/format";
import { validIsoDate } from "@/features/finance/services/csv";
/** Display actionable savings goals; saved figures are declared balances, not bank transfers. */
export function GoalsWorkspace({
  goals,
  hidden,
  onSave,
  compact = false,
  demo = false,
}: {
  goals: Goal[];
  hidden: boolean;
  onSave: (goals: Goal[]) => void;
  compact?: boolean;
  demo?: boolean;
}) {
  const [editing, setEditing] = useState<Goal | null>(null);
  /** Open a new, intentionally empty goal rather than fabricating a financial target. */
  function addGoal() {
    setEditing({
      id: crypto.randomUUID(),
      name: "",
      target: 0,
      saved: 0,
      deadline: "2027-12-31",
      color: "#9e7aef",
      icon: "flag",
    });
  }
  /** Upsert one goal without changing any transaction or claiming a real deposit. */
  function saveGoal(goal: Goal) {
    onSave([...goals.filter((item) => item.id !== goal.id), goal]);
    setEditing(null);
  }
  return (
    <section className={compact ? "goals-section" : ""}>
      <div className="section-heading">
        <div>
          <h2>{tr(compact ? tr("เป้าหมายที่ค่อย ๆ ใกล้ขึ้น") : tr("ทุกเป้าหมาย มีทางไปถึง"))}</h2>
          <p>{tr("เงินที่ตั้งใจเก็บ เพื่อชีวิตที่อยากมี")}</p>
        </div>
        <button className="button secondary" onClick={addGoal}>
          <Icon name="plus" size={16} />
          {tr("เพิ่มเป้าหมาย")}
        </button>
      </div>
      <div className="goal-grid">
        {tr(
          goals.map((goal) => {
            const now = new Date();
            const deadline = new Date(`${goal.deadline}T12:00:00+07:00`);
            const months = Math.max(
              1,
              (deadline.getFullYear() - now.getFullYear()) * 12 +
                deadline.getMonth() -
                now.getMonth(),
            );
            const monthly = Math.ceil(Math.max(0, goal.target - goal.saved) / months);
            return (
              <article className="panel goal-card" key={goal.id}>
                <div className="goal-top">
                  <span
                    className="goal-icon"
                    style={{ color: goal.color, background: `${goal.color}1a` }}
                  >
                    <Icon name={goal.icon} size={20} />
                  </span>
                  <button
                    className="icon-button small"
                    aria-label={tr(`แก้ไขเป้าหมาย ${goal.name}`)}
                    onClick={() => setEditing(goal)}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                </div>
                <h3>{demo ? tr(goal.name) : goal.name}</h3>
                <div className="goal-numbers">
                  <strong>{tr(money(goal.saved, hidden))}</strong>
                  <span>
                    {tr(" / ")}
                    {tr(money(goal.target, hidden))}
                  </span>
                </div>
                <div className="progress-track">
                  <span
                    style={{
                      width: `${progress(goal.saved, goal.target)}%`,
                      background: goal.color,
                    }}
                  />
                </div>
                <div className="goal-meta">
                  <span>
                    {tr(progress(goal.saved, goal.target).toFixed(0))}
                    {tr("% ของเป้าหมาย")}
                  </span>
                  <span>
                    {tr(shortDate(goal.deadline))}{" "}
                    {tr(Number(goal.deadline.slice(0, 4)) + yearOffset())}
                  </span>
                </div>
                {tr(
                  !compact && (
                    <div className="goal-projection">
                      {tr(
                        goal.saved >= goal.target ? (
                          tr("ถึงเป้าหมายแล้ว")
                        ) : deadline < now ? (
                          tr("เลยกำหนดแล้ว ลองปรับวันเป้าหมาย")
                        ) : (
                          <>
                            {tr("เก็บเพิ่มประมาณ ")}
                            <strong>{tr(money(monthly, hidden))}</strong>
                            {tr(" / เดือน")}
                          </>
                        ),
                      )}
                      <small>{tr("คำนวณจากเงินต้น ไม่สมมติผลตอบแทน")}</small>
                    </div>
                  ),
                )}
              </article>
            );
          }),
        )}
      </div>
      {tr(
        !goals.length && (
          <div className="panel empty-state">
            <Icon name="flag" size={30} />
            <h3>{tr("เริ่มจากเป้าหมายที่สำคัญกับคุณ")}</h3>
            <p>{tr("ระบุยอดที่อยากเก็บและวันที่ต้องการถึงเป้าหมาย")}</p>
            <button className="button primary" onClick={addGoal}>
              {tr("สร้างเป้าหมายแรก")}
            </button>
          </div>
        ),
      )}
      {tr(
        !compact && (
          <p className="footnote">
            {tr("ยอดสะสมเป็นข้อมูลที่คุณระบุเอง การปรับยอดนี้ไม่ได้สร้างรายการโอนเงินจริง")}
          </p>
        ),
      )}
      {tr(
        editing && <GoalEditor goal={editing} onSave={saveGoal} onClose={() => setEditing(null)} />,
      )}
    </section>
  );
}
/** Validate goal amounts and an explicit deadline before saving. */
function GoalEditor({
  goal,
  onSave,
  onClose,
}: {
  goal: Goal;
  onSave: (goal: Goal) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(goal.name),
    [target, setTarget] = useState(String(goal.target / 100)),
    [saved, setSaved] = useState(String(goal.saved / 100)),
    [deadline, setDeadline] = useState(goal.deadline),
    [error, setError] = useState("");
  /** Convert baht to satang and preserve independent goal identity. */
  function submit(event: FormEvent) {
    event.preventDefault();
    const amount = parseBaht(target),
      accumulated = parseBaht(saved);
    if (
      !name.trim() ||
      amount === null ||
      amount <= 0 ||
      accumulated === null ||
      !validIsoDate(deadline)
    ) {
      setError(tr("กรอกชื่อ ยอดเป้าหมายมากกว่า 0 ยอดสะสม และวันที่ให้ครบ"));
      return;
    }
    onSave({ ...goal, name: name.trim(), target: amount, saved: accumulated, deadline });
  }
  return (
    <Modal title={tr(goal.name ? tr("แก้ไขเป้าหมาย") : tr("สร้างเป้าหมาย"))} onClose={onClose}>
      <form className="form-grid" onSubmit={submit} onChange={() => setError("")}>
        <label className="full">
          {tr("ชื่อเป้าหมาย")}
          <input
            autoFocus
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          {tr("ยอดเป้าหมาย (บาท)")}
          <input
            inputMode="decimal"
            required
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </label>
        <label>
          {tr("สะสมแล้ว (บาท)")}
          <input
            inputMode="decimal"
            required
            value={saved}
            onChange={(event) => setSaved(event.target.value)}
          />
        </label>
        <label className="full">
          {tr("วันที่อยากถึงเป้าหมาย")}
          <input
            type="date"
            required
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
          />
        </label>
        {tr(
          error && (
            <p className="error-message full" role="alert">
              {tr(error)}
            </p>
          ),
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button type="submit" className="button primary">
            {tr("บันทึกเป้าหมาย")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

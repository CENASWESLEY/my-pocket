"use client";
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
}: {
  goals: Goal[];
  hidden: boolean;
  onSave: (goals: Goal[]) => void;
  compact?: boolean;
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
          <h2>{compact ? "เป้าหมายที่ค่อย ๆ ใกล้ขึ้น" : "ทุกเป้าหมาย มีทางไปถึง"}</h2>
          <p>เงินที่ตั้งใจเก็บ เพื่อชีวิตที่อยากมี</p>
        </div>
        <button className="button secondary" onClick={addGoal}>
          <Icon name="plus" size={16} />
          เพิ่มเป้าหมาย
        </button>
      </div>
      <div className="goal-grid">
        {goals.map((goal) => {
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
                  aria-label={`แก้ไขเป้าหมาย ${goal.name}`}
                  onClick={() => setEditing(goal)}
                >
                  <Icon name="edit" size={16} />
                </button>
              </div>
              <h3>{goal.name}</h3>
              <div className="goal-numbers">
                <strong>{money(goal.saved, hidden)}</strong>
                <span> / {money(goal.target, hidden)}</span>
              </div>
              <div className="progress-track">
                <span
                  style={{ width: `${progress(goal.saved, goal.target)}%`, background: goal.color }}
                />
              </div>
              <div className="goal-meta">
                <span>{progress(goal.saved, goal.target).toFixed(0)}% ของเป้าหมาย</span>
                <span>
                  {shortDate(goal.deadline)} {Number(goal.deadline.slice(0, 4)) + 543}
                </span>
              </div>
              {!compact && (
                <div className="goal-projection">
                  {goal.saved >= goal.target ? (
                    "ถึงเป้าหมายแล้ว"
                  ) : deadline < now ? (
                    "เลยกำหนดแล้ว ลองปรับวันเป้าหมาย"
                  ) : (
                    <>
                      เก็บเพิ่มประมาณ <strong>{money(monthly, hidden)}</strong> / เดือน
                    </>
                  )}
                  <small>คำนวณจากเงินต้น ไม่สมมติผลตอบแทน</small>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {!goals.length && (
        <div className="panel empty-state">
          <Icon name="flag" size={30} />
          <h3>เริ่มจากเป้าหมายที่สำคัญกับคุณ</h3>
          <p>ระบุยอดที่อยากเก็บและวันที่ต้องการถึงเป้าหมาย</p>
          <button className="button primary" onClick={addGoal}>
            สร้างเป้าหมายแรก
          </button>
        </div>
      )}
      {!compact && (
        <p className="footnote">
          ยอดสะสมเป็นข้อมูลที่คุณระบุเอง การปรับยอดนี้ไม่ได้สร้างรายการโอนเงินจริง
        </p>
      )}
      {editing && <GoalEditor goal={editing} onSave={saveGoal} onClose={() => setEditing(null)} />}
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
      setError("กรอกชื่อ ยอดเป้าหมายมากกว่า 0 ยอดสะสม และวันที่ให้ครบ");
      return;
    }
    onSave({ ...goal, name: name.trim(), target: amount, saved: accumulated, deadline });
  }
  return (
    <Modal title={goal.name ? "แก้ไขเป้าหมาย" : "สร้างเป้าหมาย"} onClose={onClose}>
      <form className="form-grid" onSubmit={submit} onChange={() => setError("")}>
        <label className="full">
          ชื่อเป้าหมาย
          <input
            autoFocus
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          ยอดเป้าหมาย (บาท)
          <input
            inputMode="decimal"
            required
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </label>
        <label>
          สะสมแล้ว (บาท)
          <input
            inputMode="decimal"
            required
            value={saved}
            onChange={(event) => setSaved(event.target.value)}
          />
        </label>
        <label className="full">
          วันที่อยากถึงเป้าหมาย
          <input
            type="date"
            required
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
          />
        </label>
        {error && (
          <p className="error-message full" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button type="submit" className="button primary">
            บันทึกเป้าหมาย
          </button>
        </div>
      </form>
    </Modal>
  );
}

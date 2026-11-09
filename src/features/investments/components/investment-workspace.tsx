"use client";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import type { Holding } from "@/features/finance/types";
import { money, parseBaht } from "@/lib/format";
import { validIsoDate } from "@/features/finance/services/csv";

/** Show declared portfolio valuations separately from cash contributions and income. */
export function ManualHoldingsWorkspace({
  holdings,
  hidden,
  onSave,
}: {
  holdings: Holding[];
  hidden: boolean;
  onSave: (holdings: Holding[]) => void;
}) {
  const [editing, setEditing] = useState<Holding | null>(null);
  const cost = holdings.reduce((sum, item) => sum + item.cost, 0),
    value = holdings.reduce((sum, item) => sum + item.value, 0);
  /** Add a blank asset; never imply live prices or an existing brokerage connection. */
  function addHolding() {
    setEditing({
      id: crypto.randomUUID(),
      name: "",
      symbol: "",
      assetClass: "กองทุนรวม",
      cost: 0,
      value: 0,
      updatedAt: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date()),
      color: "#9e7aef",
    });
  }
  /** Replace an asset valuation without modifying historical bank transactions. */
  function saveHolding(holding: Holding) {
    onSave([...holdings.filter((item) => item.id !== holding.id), holding]);
    setEditing(null);
  }
  return (
    <>
      <div className="metrics three">
        <div className="metric">
          <span>มูลค่าพอร์ตปัจจุบัน</span>
          <strong>{money(value, hidden)}</strong>
          <small>จากมูลค่าที่คุณอัปเดต</small>
        </div>
        <div className="metric">
          <span>ต้นทุนรวม</span>
          <strong>{money(cost, hidden)}</strong>
          <small>แยกจากเงินเติมพอร์ตในแต่ละเดือน</small>
        </div>
        <div className="metric">
          <span>กำไร / ขาดทุนที่ยังไม่ขาย</span>
          <strong className={value >= cost ? "positive" : "negative"}>
            {value >= cost ? "+" : ""}
            {money(value - cost, hidden)}
          </strong>
          <small>
            {cost ? `${(((value - cost) / cost) * 100).toFixed(2)}% จากต้นทุน` : "ยังไม่มีต้นทุน"}
          </small>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>สินทรัพย์ของคุณ</h2>
            <p>อัปเดตด้วยตัวเอง · ไม่ใช่ราคาตลาดแบบเรียลไทม์</p>
          </div>
          <button className="button secondary" onClick={addHolding}>
            <Icon name="plus" size={16} />
            เพิ่มสินทรัพย์
          </button>
        </div>
        <div className="holdings-list">
          {holdings.map((item) => (
            <div className="holding-row" key={item.id}>
              <span
                className="asset-symbol"
                style={{ background: `${item.color}1a`, color: item.color }}
              >
                {item.symbol.slice(0, 2) || "—"}
              </span>
              <div className="holding-name">
                <strong>{item.name}</strong>
                <small>
                  {item.assetClass} · อัปเดต {item.updatedAt}
                </small>
              </div>
              <div className="holding-value">
                <strong>{money(item.value, hidden)}</strong>
                <small className={item.value >= item.cost ? "positive" : "negative"}>
                  {item.value >= item.cost ? "+" : ""}
                  {money(item.value - item.cost, hidden)}
                </small>
              </div>
              <button
                className="icon-button"
                aria-label={`แก้ไขสินทรัพย์ ${item.name}`}
                onClick={() => setEditing(item)}
              >
                <Icon name="edit" size={17} />
              </button>
            </div>
          ))}
        </div>
        {!holdings.length && (
          <div className="empty-state">
            <Icon name="trending" size={30} />
            <h3>รวมภาพพอร์ตของคุณไว้ที่เดียว</h3>
            <p>เพิ่มสินทรัพย์ ต้นทุน และมูลค่าล่าสุด เพื่อเริ่มติดตาม</p>
            <button className="button primary" onClick={addHolding}>
              เพิ่มสินทรัพย์แรก
            </button>
          </div>
        )}
      </section>
      <p className="footnote">
        กำไรที่ยังไม่ขายไม่ใช่เงินสดรับเข้า ข้อมูลส่วนนี้ไม่ใช่คำแนะนำให้ซื้อหรือขายสินทรัพย์
      </p>
      {editing && (
        <HoldingEditor holding={editing} onSave={saveHolding} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

/** Edit a manual valuation and require its actual update date. */
function HoldingEditor({
  holding,
  onSave,
  onClose,
}: {
  holding: Holding;
  onSave: (holding: Holding) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(holding),
    [cost, setCost] = useState(String(holding.cost / 100)),
    [value, setValue] = useState(String(holding.value / 100)),
    [error, setError] = useState("");
  /** Validate monetary inputs before committing a portfolio snapshot. */
  function submit(event: FormEvent) {
    event.preventDefault();
    const original = parseBaht(cost),
      current = parseBaht(value);
    if (
      !draft.name.trim() ||
      original === null ||
      current === null ||
      !validIsoDate(draft.updatedAt)
    ) {
      setError("ระบุชื่อ ต้นทุน มูลค่า และวันที่ให้ถูกต้อง");
      return;
    }
    onSave({ ...draft, name: draft.name.trim(), cost: original, value: current });
  }
  return (
    <Modal title="ข้อมูลสินทรัพย์" onClose={onClose}>
      <form className="form-grid" onSubmit={submit} onChange={() => setError("")}>
        <label className="full">
          ชื่อสินทรัพย์
          <input
            autoFocus
            required
            maxLength={150}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <label>
          ชื่อย่อ
          <input
            maxLength={12}
            value={draft.symbol}
            onChange={(event) => setDraft({ ...draft, symbol: event.target.value })}
          />
        </label>
        <label>
          ประเภทสินทรัพย์
          <select
            value={draft.assetClass}
            onChange={(event) => setDraft({ ...draft, assetClass: event.target.value })}
          >
            {["กองทุนรวม", "หุ้น", "ตราสารหนี้", "ทองคำ", "คริปโท", "อื่น ๆ"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          ต้นทุน (บาท)
          <input
            inputMode="decimal"
            required
            value={cost}
            onChange={(event) => setCost(event.target.value)}
          />
        </label>
        <label>
          มูลค่าปัจจุบัน (บาท)
          <input
            inputMode="decimal"
            required
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <label className="full">
          วันที่ของมูลค่านี้
          <input
            type="date"
            required
            value={draft.updatedAt}
            onChange={(event) => setDraft({ ...draft, updatedAt: event.target.value })}
          />
        </label>
        {error && (
          <p role="alert" className="error-message full">
            {error}
          </p>
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="button primary">บันทึกสินทรัพย์</button>
        </div>
      </form>
    </Modal>
  );
}

"use client";
import { tr } from "@/lib/i18n";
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
          <span>{tr("มูลค่าพอร์ตปัจจุบัน")}</span>
          <strong>{tr(money(value, hidden))}</strong>
          <small>{tr("จากมูลค่าที่คุณอัปเดต")}</small>
        </div>
        <div className="metric">
          <span>{tr("ต้นทุนรวม")}</span>
          <strong>{tr(money(cost, hidden))}</strong>
          <small>{tr("แยกจากเงินเติมพอร์ตในแต่ละเดือน")}</small>
        </div>
        <div className="metric">
          <span>{tr("กำไร / ขาดทุนที่ยังไม่ขาย")}</span>
          <strong className={value >= cost ? "positive" : "negative"}>
            {tr(value >= cost ? "+" : "")}
            {tr(money(value - cost, hidden))}
          </strong>
          <small>
            {tr(
              cost
                ? tr(`${(((value - cost) / cost) * 100).toFixed(2)}% จากต้นทุน`)
                : tr("ยังไม่มีต้นทุน"),
            )}
          </small>
        </div>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{tr("สินทรัพย์ของคุณ")}</h2>
            <p>{tr("อัปเดตด้วยตัวเอง \u00B7 ไม่ใช่ราคาตลาดแบบเรียลไทม์")}</p>
          </div>
          <button className="button secondary" onClick={addHolding}>
            <Icon name="plus" size={16} />
            {tr("เพิ่มสินทรัพย์")}
          </button>
        </div>
        <div className="holdings-list">
          {tr(
            holdings.map((item) => (
              <div className="holding-row" key={item.id}>
                <span
                  className="asset-symbol"
                  style={{ background: `${item.color}1a`, color: item.color }}
                >
                  {tr(item.symbol.slice(0, 2) || "—")}
                </span>
                <div className="holding-name">
                  <strong>{item.name.includes("(ตัวอย่าง)") ? tr(item.name) : item.name}</strong>
                  <small>
                    {tr(item.assetClass)}
                    {tr(" \u00B7 อัปเดต ")}
                    {tr(item.updatedAt)}
                  </small>
                </div>
                <div className="holding-value">
                  <strong>{tr(money(item.value, hidden))}</strong>
                  <small className={item.value >= item.cost ? "positive" : "negative"}>
                    {tr(item.value >= item.cost ? "+" : "")}
                    {tr(money(item.value - item.cost, hidden))}
                  </small>
                </div>
                <button
                  className="icon-button"
                  aria-label={tr(`แก้ไขสินทรัพย์ ${item.name}`)}
                  onClick={() => setEditing(item)}
                >
                  <Icon name="edit" size={17} />
                </button>
              </div>
            )),
          )}
        </div>
        {tr(
          !holdings.length && (
            <div className="empty-state">
              <Icon name="trending" size={30} />
              <h3>{tr("รวมภาพพอร์ตของคุณไว้ที่เดียว")}</h3>
              <p>{tr("เพิ่มสินทรัพย์ ต้นทุน และมูลค่าล่าสุด เพื่อเริ่มติดตาม")}</p>
              <button className="button primary" onClick={addHolding}>
                {tr("เพิ่มสินทรัพย์แรก")}
              </button>
            </div>
          ),
        )}
      </section>
      <p className="footnote">
        {tr(
          "กำไรที่ยังไม่ขายไม่ใช่เงินสดรับเข้า ข้อมูลส่วนนี้ไม่ใช่คำแนะนำให้ซื้อหรือขายสินทรัพย์",
        )}
      </p>
      {tr(
        editing && (
          <HoldingEditor holding={editing} onSave={saveHolding} onClose={() => setEditing(null)} />
        ),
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
      setError(tr("ระบุชื่อ ต้นทุน มูลค่า และวันที่ให้ถูกต้อง"));
      return;
    }
    onSave({ ...draft, name: draft.name.trim(), cost: original, value: current });
  }
  return (
    <Modal title={tr("ข้อมูลสินทรัพย์")} onClose={onClose}>
      <form className="form-grid" onSubmit={submit} onChange={() => setError("")}>
        <label className="full">
          {tr("ชื่อสินทรัพย์")}
          <input
            autoFocus
            required
            maxLength={150}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <label>
          {tr("ชื่อย่อ")}
          <input
            maxLength={12}
            value={draft.symbol}
            onChange={(event) => setDraft({ ...draft, symbol: event.target.value })}
          />
        </label>
        <label>
          {tr("ประเภทสินทรัพย์")}
          <select
            value={draft.assetClass}
            onChange={(event) => setDraft({ ...draft, assetClass: event.target.value })}
          >
            {tr(
              ["กองทุนรวม", "หุ้น", "ตราสารหนี้", "ทองคำ", "คริปโท", "อื่น ๆ"].map((item) => (
                <option key={item} value={item}>
                  {tr(item)}
                </option>
              )),
            )}
          </select>
        </label>
        <label>
          {tr("ต้นทุน (บาท)")}
          <input
            inputMode="decimal"
            required
            value={cost}
            onChange={(event) => setCost(event.target.value)}
          />
        </label>
        <label>
          {tr("มูลค่าปัจจุบัน (บาท)")}
          <input
            inputMode="decimal"
            required
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <label className="full">
          {tr("วันที่ของมูลค่านี้")}
          <input
            type="date"
            required
            value={draft.updatedAt}
            onChange={(event) => setDraft({ ...draft, updatedAt: event.target.value })}
          />
        </label>
        {tr(
          error && (
            <p role="alert" className="error-message full">
              {tr(error)}
            </p>
          ),
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button className="button primary">{tr("บันทึกสินทรัพย์")}</button>
        </div>
      </form>
    </Modal>
  );
}

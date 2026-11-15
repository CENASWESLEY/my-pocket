"use client";
import { useState, type FormEvent } from "react";
import { tr } from "@/lib/i18n";
import { money, parseBaht } from "@/lib/format";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import type {
  FinancialAccount,
  FinanceState,
  Section,
  Transaction,
} from "@/features/finance/types";
import {
  getAccountViews,
  maskAccountNumber,
  accountDate,
  todayInBangkok,
  type AccountView,
} from "../services/accounts";
import { AccountEditor } from "./account-editor";
import { DatedStatement } from "@/features/transactions/components/dated-statement";
import { LEDGER_COLUMNS, ledgerRow } from "@/features/transactions/components/ledger-presentation";
import { DimeSaveStatement } from "./dime-save-statement";
import { BrokerStatement } from "@/features/investments/components/broker-statement";
import { positions } from "@/features/investments/services/ledger";
export function AccountsWorkspace({
  state,
  hidden,
  onSave,
  onSaveState,
  onNavigate,
}: {
  state: FinanceState;
  hidden: boolean;
  onSave: (a: FinancialAccount[]) => boolean;
  onSaveState: (s: FinanceState) => boolean;
  onNavigate: (s: Section) => void;
  onEditTransaction?: (t: Transaction) => void;
}) {
  const views = getAccountViews(state),
    [editing, setEditing] = useState<AccountView | null>(null),
    [adding, setAdding] = useState<AccountView | null>(null),
    [selected, setSelected] = useState<FinancialAccount["id"]>("dime-main");
  const known = views.filter((v) => v.snapshot),
    total = known.reduce((s, v) => s + v.snapshot!.balance, 0),
    current = views.find((v) => v.account.id === selected)!;
  function saveAccount(account: FinancialAccount) {
    const all = new Map((state.accounts ?? []).map((a) => [a.id, a]));
    all.set(account.id, account);
    return onSave([...all.values()]);
  }
  const assetRows = state.investmentLedger
    ? positions(state.investmentLedger).filter((p) => p.quantity !== 0)
    : [];
  return (
    <div className="accounts-workspace">
      <section className="account-summary">
        <div className="account-summary-total">
          <h2>{tr("ทรัพย์สินที่ติดตาม")}</h2>
          <p className="account-total">
            {!hidden && known.some((v) => v.snapshot!.estimated) ? "≈ " : ""}
            {known.length ? money(total, hidden, true) : "—"}
          </p>
          <p className="account-summary-note">
            {tr("รวม SCB + Dime Save + เงินสด Dime USD + มูลค่าสินทรัพย์ที่บันทึก เพียงครั้งเดียว")}
          </p>
          {known.length < views.length && (
            <p className="account-summary-note">
              {tr("บัญชีที่ยังไม่มียอดไม่รวมอยู่ในยอดสรุปนี้")}
            </p>
          )}
        </div>
        <div className="account-allocation">
          <p>
            {tr(
              "ยอดประมาณใน Dime USD และ asset value เป็นมูลค่า THB ที่บันทึกเอง ไม่ใช่ยอด USD และไม่ปรับตามกำไรหรือขาดทุนตลาด",
            )}
          </p>
          <small>{tr("แต่ละบัญชีอ้างอิงคนละวันที่ ตรวจวันที่บนบัตรก่อนเทียบยอด")}</small>
        </div>
      </section>
      <div className="account-cards">
        {views.map((v) => (
          <article
            key={v.account.id}
            className={
              "account-card " +
              (v.account.provider === "scb" ? "account-card-scb" : "account-card-dime")
            }
            aria-label={v.account.name}
          >
            <div className="account-card-top">
              <span className="account-card-type">
                <span className="account-chip" />
                {v.account.id === "dime-usd"
                  ? tr("เงินสดลงทุน · มูลค่า THB")
                  : v.account.id === "dime-assets"
                    ? tr("สินทรัพย์ลงทุน · มูลค่าที่บันทึก")
                    : tr("บัญชีเงินฝาก THB")}
              </span>
              <button
                className="account-card-edit"
                aria-label={tr("แก้ไขบัญชี") + " " + v.account.name}
                onClick={() => setEditing(v)}
              >
                <Icon name="edit" size={17} />
              </button>
            </div>
            <h2 className="account-card-name">{v.account.name}</h2>
            <p className="account-card-number">{tr(maskAccountNumber(v.account.number, hidden))}</p>
            <div className="account-card-balance">
              {v.snapshot
                ? (!hidden && v.snapshot.estimated ? "≈ " : "") +
                  money(v.snapshot.balance, hidden, true)
                : tr("ยังไม่มีข้อมูลยอด")}
            </div>
            <div className="account-card-bottom">
              <span>
                {tr(
                  v.source === "statement"
                    ? "ยอดตาม statement และบันทึกเพิ่มเติม"
                    : v.snapshot
                      ? "ยอดประมาณที่บันทึกเอง"
                      : "เพิ่มยอดหรือนำเข้าไฟล์",
                )}
              </span>
              {v.snapshot && <time>{accountDate(v.snapshot.asOf)}</time>}
            </div>
            <div className="account-card-actions">
              <button
                onClick={() => setSelected(v.account.id)}
                aria-pressed={selected === v.account.id}
              >
                {tr("ดูรายการ")}
              </button>
              <button onClick={() => setAdding(v)}>{tr("เพิ่มรายการ")}</button>
            </div>
          </article>
        ))}
      </div>
      {state.accounts?.some((a) => a.id === "dime-main" && !a.purpose && a.snapshot) && (
        <p className="footnote">
          {tr(
            "ยอด Dime รวมแบบเดิมยังอยู่ในข้อมูลสำรอง แต่ไม่ถือเป็นยอด Dime Save และไม่นับซ้ำกับบัตรแยกใหม่",
          )}
        </p>
      )}
      <div className="account-detail-tabs" aria-label={tr("เลือกรายการบัญชี")}>
        {views.map((v) => (
          <button
            key={v.account.id}
            className="button secondary"
            aria-pressed={selected === v.account.id}
            onClick={() => setSelected(v.account.id)}
          >
            {v.account.name}
          </button>
        ))}
      </div>
      {selected === "dime-main" && (
        <DimeSaveStatement state={state} hidden={hidden} onSave={onSaveState} />
      )}
      {selected === "scb-main" && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{tr("บัญชี SCB")}</h2>
              <p>
                {tr("รายการ SCB ทั้งหมดอยู่ในหน้ารายการ หน้านี้แสดงยอดบัญชีและรายการ KKP แยกกัน")}
              </p>
            </div>
          </div>
          <button className="button secondary" onClick={() => onNavigate("transactions")}>
            {tr("ไปหน้ารายการ")}
          </button>
          <button className="button secondary" onClick={() => onNavigate("import")}>
            {tr("นำเข้า statement SCB")}
          </button>
        </section>
      )}
      {selected === "dime-usd" && (
        <>
          <div className="panel">
            <h2>{tr("Dime USD · Statement ซื้อขายหุ้น")}</h2>
            <p className="footnote">
              {tr(
                "ประวัติหุ้นเก็บใน USD ต้นฉบับ ยอดบนบัตรเป็นมูลค่าเงินบาทที่คุณบันทึก แยกจากยอดที่คำนวณจาก CSV จนกว่าจะมีประวัติ FX และเงินสดครบ",
              )}
            </p>
            <button className="button secondary" onClick={() => onNavigate("investments")}>
              {tr("บันทึกซื้อขายหรือนำเข้า CSV หุ้น")}
            </button>
          </div>
          <BrokerStatement state={state} hidden={hidden} />
        </>
      )}
      {selected === "dime-assets" && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{tr("Dime asset value")}</h2>
              <p>
                {tr(
                  "มูลค่าที่บันทึก ไม่รวมการปรับกำไรขาดทุนจากราคาตลาด ตารางหุ้นด้านล่างอ้างอิง CSV แยกต่างหาก",
                )}
              </p>
            </div>
          </div>
          <div className="broker-table-scroll">
            <table className="broker-table">
              <thead>
                <tr>
                  <th>{tr("หุ้น")}</th>
                  <th>{tr("จำนวนคงเหลือ")}</th>
                  <th>{tr("ต้นทุนคงเหลือ")}</th>
                </tr>
              </thead>
              <tbody>
                {assetRows.map((p) => (
                  <tr key={p.currency + p.symbol}>
                    <td>{p.symbol}</td>
                    <td>{hidden ? "••••" : p.quantity}</td>
                    <td>
                      {hidden
                        ? "••••"
                        : p.cost.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      {" " + p.currency}
                      {p.reviewRequired ? " · " + tr("รอตรวจข้อมูล") : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>
              {tr("รายการที่บันทึกเอง")}
              {" · " + current.account.name}
            </h2>
            <p>{tr("รายการปรับยอดเงินบาทของบัตร ไม่สร้างธุรกรรมซื้อขายหุ้นหรือเงินโอน SCB ซ้ำ")}</p>
          </div>
          <button className="button secondary" onClick={() => setAdding(current)}>
            {tr("เพิ่มรายการ")}
          </button>
        </div>
        {current.account.entries?.length ? (
          <DatedStatement
            key={current.account.id}
            preferenceKey={`markpocket.manual-${current.account.id}-view.v1`}
            columns={LEDGER_COLUMNS}
            rows={[...current.account.entries].reverse().map((e) =>
              ledgerRow({
                id: e.id,
                date: e.date,
                title: e.note || tr(e.direction === "in" ? "เงินเข้า" : "เงินออก"),
                subtitle: tr("รายการที่บันทึกเอง"),
                detail: e.includedInSnapshot ? tr("รวมในยอดตั้งต้นแล้ว") : undefined,
                type: tr(e.direction === "in" ? "เงินเข้า" : "เงินออก"),
                tone: e.direction === "in" ? "positive" : "negative",
                amount: (
                  <>
                    {e.direction === "in" ? "+" : "−"}
                    {money(e.amount, hidden, true)}
                  </>
                ),
                status: tr("บันทึกเอง"),
                confirmed: true,
              }),
            )}
          />
        ) : (
          <p className="footnote">{tr("ยังไม่มีรายการที่บันทึกเอง")}</p>
        )}
      </section>
      {editing && (
        <AccountEditor
          account={
            editing.source === "manual" && editing.snapshot
              ? { ...editing.account, snapshot: editing.snapshot }
              : editing.account
          }
          statementManaged={editing.source === "statement"}
          onSave={saveAccount}
          onClose={() => setEditing(null)}
        />
      )}
      {adding && (
        <AddAccountEntry
          statementDate={
            adding.account.id === "scb-main"
              ? [...(state.statements ?? [])]
                  .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
                  .at(-1)?.periodEnd
              : state.dimeSave?.statements.at(-1)?.periodEnd
          }
          view={adding}
          onClose={() => setAdding(null)}
          onSave={saveAccount}
        />
      )}
    </div>
  );
}
function AddAccountEntry({
  view,
  statementDate,
  onSave,
  onClose,
}: {
  view: AccountView;
  statementDate?: string;
  onSave: (a: FinancialAccount) => boolean;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(""),
    [direction, setDirection] = useState<"in" | "out">("in"),
    [date, setDate] = useState(todayInBangkok()),
    [note, setNote] = useState(""),
    [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseBaht(amount);
    if (!view.snapshot) {
      setError(tr("เพิ่มยอดตั้งต้นบนบัตร หรือนำเข้า statement ก่อนบันทึกรายการ"));
      return;
    }
    if (
      value === null ||
      value <= 0 ||
      date < view.snapshot.asOf ||
      (view.source === "statement" && statementDate !== undefined && date <= statementDate) ||
      view.snapshot.balance + (direction === "in" ? value : -value) < 0
    ) {
      setError(tr("ตรวจจำนวนเงิน วันที่ต้องไม่ก่อนยอดล่าสุด และยอดคงเหลือต้องไม่ติดลบ"));
      return;
    }
    const entry = { id: crypto.randomUUID(), date, direction, amount: value, note };
    if (onSave({ ...view.account, entries: [...(view.account.entries ?? []), entry] })) onClose();
  }
  return (
    <Modal title={tr("เพิ่มรายการ") + " · " + view.account.name} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <label>
          {tr("วันที่")}
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          {tr("ประเภท")}
          <select value={direction} onChange={(e) => setDirection(e.target.value as "in" | "out")}>
            <option value="in">{tr("เงินเข้า")}</option>
            <option value="out">{tr("เงินออก")}</option>
          </select>
        </label>
        <label>
          {tr("จำนวนเงิน (THB)")}
          <input
            required
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="full">
          {tr("บันทึก")}
          <textarea
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {error && (
          <p className="error-message full" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions full">
          <button className="button primary">{tr("บันทึกรายการ")}</button>
        </div>
      </form>
    </Modal>
  );
}

"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import type {
  FinancialAccount,
  FinanceState,
  Section,
  Transaction,
} from "@/features/finance/types";
import { AccountStatement } from "./account-statement";
import { money } from "@/lib/format";
import {
  accountDate,
  getAccountViews,
  maskAccountNumber,
  type AccountView,
} from "../services/accounts";
import { AccountEditor } from "./account-editor";

/** Present account-level snapshots with their dates and source, never combined with holdings twice. */
export function AccountsWorkspace({
  state,
  hidden,
  onSave,
  onNavigate,
  onEditTransaction,
}: {
  state: FinanceState;
  hidden: boolean;
  onSave: (accounts: FinancialAccount[]) => boolean;
  onNavigate: (section: Section) => void;
  onEditTransaction: (transaction: Transaction) => void;
}) {
  const views = getAccountViews(state);
  const [editing, setEditing] = useState<AccountView | null>(null);
  const known = views.filter((view) => view.snapshot !== null);
  const total = known.reduce((sum, view) => sum + view.snapshot!.balance, 0);
  const estimated = known.some((view) => view.snapshot!.estimated);
  const bank = views.find((view) => view.account.provider === "scb")!;
  const investment = views.find((view) => view.account.provider === "dime")!;
  const bankPercent = total > 0 ? ((bank.snapshot?.balance ?? 0) / total) * 100 : 0;
  const investmentPercent = total > 0 ? ((investment.snapshot?.balance ?? 0) / total) * 100 : 0;

  /** Save the edited account while preserving its sibling and the legacy backup format. */
  function saveAccount(account: FinancialAccount): boolean {
    return onSave(views.map((view) => (view.account.id === account.id ? account : view.account)));
  }

  return (
    <div className="accounts-workspace">
      <section className="account-summary" aria-labelledby="account-summary-title">
        <div className="account-summary-total">
          <h2 id="account-summary-title">ทรัพย์สินที่ติดตาม</h2>
          <p className="account-total" aria-live="polite">
            {!hidden && estimated && <span className="account-approx">≈ </span>}
            {known.length ? money(total, hidden, true) : "—"}
          </p>
          <p className="account-summary-note">
            {known.length === 0
              ? "เพิ่มยอดบัญชี หรือนำเข้า statement เพื่อเริ่มติดตาม"
              : known.length < views.length
                ? `รวมเฉพาะ ${known.length} บัญชีที่มียอด อีกบัญชียังไม่มีข้อมูล`
                : estimated
                  ? "รวมยอดตามข้อมูลที่มี บางบัญชีเป็นค่าประมาณ"
                  : "รวมยอดตามวันที่ล่าสุดของแต่ละบัญชี"}
          </p>
        </div>
        <div className="account-allocation">
          <div
            className={`account-allocation-bar ${hidden || !total ? "is-empty" : ""}`}
            aria-hidden="true"
          >
            {!hidden && total > 0 && (
              <>
                <span style={{ width: `${bankPercent}%` }} />
                <span style={{ width: `${investmentPercent}%` }} />
              </>
            )}
          </div>
          <div className="account-allocation-row">
            <span>
              <i className="account-dot scb" />
              เงินในธนาคาร
            </span>
            <strong>{hidden ? "•••" : `${bankPercent.toFixed(1)}%`}</strong>
          </div>
          <div className="account-allocation-row">
            <span>
              <i className="account-dot dime" />
              บัญชีลงทุน
            </span>
            <strong>{hidden ? "•••" : `${investmentPercent.toFixed(1)}%`}</strong>
          </div>
          <small>มูลค่าบัญชีลงทุนรวมครั้งเดียว ไม่บวกพอร์ตซ้ำ</small>
        </div>
      </section>

      <div className="account-cards">
        {views.map((view) => (
          <AccountCard
            key={view.account.id}
            view={view}
            hidden={hidden}
            onEdit={() => setEditing(view)}
          />
        ))}
      </div>

      <AccountStatement state={state} hidden={hidden} onEdit={onEditTransaction} />
      <div className="account-detail-grid">
        <section className="panel account-update-panel">
          <div className="panel-heading">
            <div>
              <h2>อัปเดตยอดบัญชี</h2>
              <p>statement ใหม่ ช่วยให้เห็นยอด SCB ตามบัญชี</p>
            </div>
            <Icon name="file" size={22} />
          </div>
          <ol className="account-import-steps">
            <li>
              <span>1</span>อัปโหลด
            </li>
            <li>
              <span>2</span>ตรวจสอบ
            </li>
            <li>
              <span>3</span>ยืนยัน
            </li>
          </ol>
          <div className="account-source-status">
            <Icon name={bank.source === "statement" ? "check" : "upload"} size={18} />
            <div>
              <strong>
                {bank.source === "statement"
                  ? `ตรวจสอบแล้ว ${bank.statementCount} ไฟล์`
                  : "ยังไม่มี statement ในพื้นที่นี้"}
              </strong>
              <p>
                {bank.source === "statement"
                  ? `ยอด SCB ณ ${accountDate(bank.snapshot!.asOf)}`
                  : "ไฟล์เดิมและรายการที่มีจะถูกตรวจซ้ำก่อนเพิ่ม"}
              </p>
            </div>
          </div>
          <button className="button primary" onClick={() => onNavigate("import")}>
            <Icon name="upload" size={17} />
            นำเข้า statement SCB
          </button>
          <p className="account-inline-note">
            อัปเดตหลังนำเข้าและยืนยัน ยังไม่เชื่อมต่อธนาคารอัตโนมัติ
          </p>
        </section>
        <section className="panel account-investment-panel">
          <div className="panel-heading">
            <div>
              <h2>ภายในบัญชี Dime</h2>
              <p>แยกเงินสดออกจากมูลค่าสินทรัพย์</p>
            </div>
            <Icon name="trending" size={22} />
          </div>
          <dl className="account-breakdown">
            <div>
              <dt>เงินสด</dt>
              <dd>
                {investment.snapshot?.cash !== undefined
                  ? money(investment.snapshot.cash, hidden, true)
                  : "ยังไม่ระบุ"}
              </dd>
            </div>
            <div>
              <dt>มูลค่าสินทรัพย์</dt>
              <dd>
                {investment.snapshot?.assets !== undefined
                  ? money(investment.snapshot.assets, hidden, true)
                  : "ยังไม่ระบุ"}
              </dd>
            </div>
            <div className="account-breakdown-total">
              <dt>มูลค่ารวมบัญชี</dt>
              <dd>
                {investment.snapshot
                  ? `${!hidden && investment.snapshot.estimated ? "≈ " : ""}${money(investment.snapshot.balance, hidden, true)}`
                  : "—"}
              </dd>
            </div>
          </dl>
          <button className="button secondary" onClick={() => setEditing(investment)}>
            <Icon name="edit" size={16} />
            อัปเดตมูลค่า Dime
          </button>
          <p className="account-inline-note">อัปเดตมูลค่าด้วยตัวเอง ไม่ใช่ราคาตลาดเรียลไทม์</p>
        </section>
      </div>
      <div className="account-explainer">
        <Icon name="transfer" size={20} />
        <div>
          <strong>ย้ายเงินระหว่างบัญชี ไม่ใช่รายได้ใหม่</strong>
          <p>
            ตรวจและจัดประเภทรายการเป็น “โอนภายใน” จากหน้ารายการ ยอดบนบัตรอ้างอิง statement
            หรือมูลค่าที่คุณบันทึก
          </p>
        </div>
        <button className="text-button" onClick={() => onNavigate("transactions")}>
          ตรวจรายการ
          <Icon name="right" size={16} />
        </button>
      </div>
      <p className="account-date-note">
        <Icon name="help" size={15} />
        ยอดแต่ละบัญชีอาจเป็นคนละวันที่ ควรอัปเดตทั้งสองบัญชีให้ใกล้เคียงกัน
      </p>
      {editing && (
        <AccountEditor
          key={editing.account.id}
          account={editing.account}
          statementManaged={editing.source === "statement"}
          onSave={saveAccount}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** Render a premium account card with permanently masked account digits and dated provenance. */
function AccountCard({
  view,
  hidden,
  onEdit,
}: {
  view: AccountView;
  hidden: boolean;
  onEdit: () => void;
}) {
  const { account, snapshot, source } = view;
  const isBank = account.provider === "scb";
  return (
    <article
      className={`account-card ${isBank ? "account-card-scb" : "account-card-dime"}`}
      aria-label={`บัญชี ${account.name}`}
    >
      <div className="account-card-top">
        <span className="account-card-type">
          <span className="account-chip" aria-hidden="true" />
          {isBank ? "บัญชีธนาคาร" : "บัญชีลงทุน"}
        </span>
        <button
          className="account-card-edit"
          aria-label={`แก้ไขบัญชี ${account.name}`}
          onClick={onEdit}
        >
          <Icon name="edit" size={17} />
        </button>
      </div>
      <h2 className="account-card-name">{account.name}</h2>
      <p className="account-card-number">{maskAccountNumber(account.number, hidden)}</p>
      <div className="account-card-balance">
        {snapshot ? (
          <>
            {!hidden && snapshot.estimated && <span>≈ </span>}
            {money(snapshot.balance, hidden, true)}
          </>
        ) : (
          <span className="account-card-empty">เพิ่มยอดบัญชี</span>
        )}
      </div>
      <div className="account-card-bottom">
        <span>
          {source === "statement"
            ? "ยอดปิดตาม statement"
            : snapshot?.estimated
              ? "ยอดประมาณที่บันทึกเอง"
              : snapshot
                ? "ยอดที่บันทึกเอง"
                : "ยังไม่มีข้อมูลยอด"}
        </span>
        {snapshot && <time dateTime={snapshot.asOf}>ณ {accountDate(snapshot.asOf)}</time>}
      </div>
    </article>
  );
}

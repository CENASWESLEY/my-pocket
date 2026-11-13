"use client";
import { tr } from "@/lib/i18n";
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
import { BrokerStatement } from "@/features/investments/components/broker-statement";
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
          <h2 id="account-summary-title">{tr("ทรัพย์สินที่ติดตาม")}</h2>
          <p className="account-total" aria-live="polite">
            {tr(!hidden && estimated && <span className="account-approx">{tr("\u2248 ")}</span>)}
            {tr(known.length ? money(total, hidden, true) : "—")}
          </p>
          <p className="account-summary-note">
            {tr(
              known.length === 0
                ? tr("เพิ่มยอดบัญชี หรือนำเข้า statement เพื่อเริ่มติดตาม")
                : known.length < views.length
                  ? tr(`รวมเฉพาะ ${known.length} บัญชีที่มียอด อีกบัญชียังไม่มีข้อมูล`)
                  : estimated
                    ? tr("รวมยอดตามข้อมูลที่มี บางบัญชีเป็นค่าประมาณ")
                    : tr("รวมยอดตามวันที่ล่าสุดของแต่ละบัญชี"),
            )}
          </p>
        </div>
        <div className="account-allocation">
          <div
            className={`account-allocation-bar ${hidden || !total ? "is-empty" : ""}`}
            aria-hidden="true"
          >
            {tr(
              !hidden && total > 0 && (
                <>
                  <span style={{ width: `${bankPercent}%` }} />
                  <span style={{ width: `${investmentPercent}%` }} />
                </>
              ),
            )}
          </div>
          <div className="account-allocation-row">
            <span>
              <i className="account-dot scb" />
              {tr("เงินในธนาคาร")}
            </span>
            <strong>{tr(hidden ? "•••" : `${bankPercent.toFixed(1)}%`)}</strong>
          </div>
          <div className="account-allocation-row">
            <span>
              <i className="account-dot dime" />
              {tr("บัญชีลงทุน")}
            </span>
            <strong>{tr(hidden ? "•••" : `${investmentPercent.toFixed(1)}%`)}</strong>
          </div>
          <small>{tr("มูลค่าบัญชีลงทุนรวมครั้งเดียว ไม่บวกพอร์ตซ้ำ")}</small>
        </div>
      </section>

      <div className="account-cards">
        {tr(
          views.map((view) => (
            <AccountCard
              key={view.account.id}
              view={view}
              hidden={hidden}
              onEdit={() => setEditing(view)}
            />
          )),
        )}
      </div>

      <AccountStatement state={state} hidden={hidden} onEdit={onEditTransaction} />
      <BrokerStatement state={state} hidden={hidden} />
      <div className="account-detail-grid">
        <section className="panel account-update-panel">
          <div className="panel-heading">
            <div>
              <h2>{tr("อัปเดตยอดบัญชี")}</h2>
              <p>{tr("statement ใหม่ ช่วยให้เห็นยอด SCB ตามบัญชี")}</p>
            </div>
            <Icon name="file" size={22} />
          </div>
          <ol className="account-import-steps">
            <li>
              <span>{tr("1")}</span>
              {tr("อัปโหลด")}
            </li>
            <li>
              <span>{tr("2")}</span>
              {tr("ตรวจสอบ")}
            </li>
            <li>
              <span>{tr("3")}</span>
              {tr("ยืนยัน")}
            </li>
          </ol>
          <div className="account-source-status">
            <Icon name={bank.source === "statement" ? "check" : "upload"} size={18} />
            <div>
              <strong>
                {tr(
                  bank.source === "statement"
                    ? tr(`ตรวจสอบแล้ว ${bank.statementCount} ไฟล์`)
                    : tr("ยังไม่มี statement ในพื้นที่นี้"),
                )}
              </strong>
              <p>
                {tr(
                  bank.source === "statement"
                    ? tr(`ยอด SCB ณ ${accountDate(bank.snapshot!.asOf)}`)
                    : tr("ไฟล์เดิมและรายการที่มีจะถูกตรวจซ้ำก่อนเพิ่ม"),
                )}
              </p>
            </div>
          </div>
          <button className="button primary" onClick={() => onNavigate("import")}>
            <Icon name="upload" size={17} />
            {tr("นำเข้า statement SCB")}
          </button>
          <p className="account-inline-note">
            {tr("อัปเดตหลังนำเข้าและยืนยัน ยังไม่เชื่อมต่อธนาคารอัตโนมัติ")}
          </p>
        </section>
        <section className="panel account-investment-panel">
          <div className="panel-heading">
            <div>
              <h2>{tr("ภายในบัญชี Dime")}</h2>
              <p>{tr("แยกเงินสดออกจากมูลค่าสินทรัพย์")}</p>
            </div>
            <Icon name="trending" size={22} />
          </div>
          <dl className="account-breakdown">
            <div>
              <dt>{tr("เงินสด")}</dt>
              <dd>
                {tr(
                  investment.snapshot?.cash !== undefined
                    ? money(investment.snapshot.cash, hidden, true)
                    : tr("ยังไม่ระบุ"),
                )}
              </dd>
            </div>
            <div>
              <dt>{tr("มูลค่าสินทรัพย์")}</dt>
              <dd>
                {tr(
                  investment.snapshot?.assets !== undefined
                    ? money(investment.snapshot.assets, hidden, true)
                    : tr("ยังไม่ระบุ"),
                )}
              </dd>
            </div>
            <div className="account-breakdown-total">
              <dt>{tr("มูลค่ารวมบัญชี")}</dt>
              <dd>
                {tr(
                  investment.snapshot
                    ? `${!hidden && investment.snapshot.estimated ? "≈ " : ""}${money(investment.snapshot.balance, hidden, true)}`
                    : "—",
                )}
              </dd>
            </div>
          </dl>
          <button className="button secondary" onClick={() => setEditing(investment)}>
            <Icon name="edit" size={16} />
            {tr("อัปเดตมูลค่า Dime")}
          </button>
          <p className="account-inline-note">
            {tr("อัปเดตมูลค่าด้วยตัวเอง ไม่ใช่ราคาตลาดเรียลไทม์")}
          </p>
        </section>
      </div>
      <div className="account-explainer">
        <Icon name="transfer" size={20} />
        <div>
          <strong>{tr("ย้ายเงินระหว่างบัญชี ไม่ใช่รายได้ใหม่")}</strong>
          <p>
            {tr(
              "ตรวจและจัดประเภทรายการเป็น \u201Cโอนภายใน\u201D จากหน้ารายการ ยอดบนบัตรอ้างอิง statement หรือมูลค่าที่คุณบันทึก",
            )}
          </p>
        </div>
        <button className="text-button" onClick={() => onNavigate("transactions")}>
          {tr("ตรวจรายการ")}
          <Icon name="right" size={16} />
        </button>
      </div>
      <p className="account-date-note">
        <Icon name="help" size={15} />
        {tr("ยอดแต่ละบัญชีอาจเป็นคนละวันที่ ควรอัปเดตทั้งสองบัญชีให้ใกล้เคียงกัน")}
      </p>
      {tr(
        editing && (
          <AccountEditor
            key={editing.account.id}
            account={editing.account}
            statementManaged={editing.source === "statement"}
            onSave={saveAccount}
            onClose={() => setEditing(null)}
          />
        ),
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
      aria-label={tr(`บัญชี ${account.name}`)}
    >
      <div className="account-card-top">
        <span className="account-card-type">
          <span className="account-chip" aria-hidden="true" />
          {tr(isBank ? tr("บัญชีธนาคาร") : tr("บัญชีลงทุน"))}
        </span>
        <button
          className="account-card-edit"
          aria-label={tr(`แก้ไขบัญชี ${account.name}`)}
          onClick={onEdit}
        >
          <Icon name="edit" size={17} />
        </button>
      </div>
      <h2 className="account-card-name">{account.name}</h2>
      <p className="account-card-number">{tr(maskAccountNumber(account.number, hidden))}</p>
      <div className="account-card-balance">
        {tr(
          snapshot ? (
            <>
              {tr(!hidden && snapshot.estimated && <span>{tr("\u2248 ")}</span>)}
              {tr(money(snapshot.balance, hidden, true))}
            </>
          ) : (
            <span className="account-card-empty">{tr("เพิ่มยอดบัญชี")}</span>
          ),
        )}
      </div>
      <div className="account-card-bottom">
        <span>
          {tr(
            source === "statement"
              ? tr("ยอดปิดตาม statement")
              : snapshot?.estimated
                ? tr("ยอดประมาณที่บันทึกเอง")
                : snapshot
                  ? tr("ยอดที่บันทึกเอง")
                  : tr("ยังไม่มีข้อมูลยอด"),
          )}
        </span>
        {tr(
          snapshot && (
            <time dateTime={snapshot.asOf}>
              {tr("ณ ")}
              {tr(accountDate(snapshot.asOf))}
            </time>
          ),
        )}
      </div>
    </article>
  );
}

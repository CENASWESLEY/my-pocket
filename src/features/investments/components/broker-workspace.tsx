"use client";
import { useRef, useState } from "react";
import { tr } from "@/lib/i18n";
import { money } from "@/lib/format";
import type { Transaction } from "@/features/finance/types";
import { downloadFile } from "@/features/finance/services/repository";
import type { InvestmentEntry, InvestmentLedger } from "../types";
import {
  brokerCashImportPlan,
  brokerBankTransfers,
  BROKER_CASH_TEMPLATE,
  parseBrokerCashCsv,
} from "../services/broker";

export function BrokerWorkspace({
  ledger,
  transactions,
  hidden,
  onSave,
}: {
  ledger: InvestmentLedger;
  transactions: Transaction[];
  hidden: boolean;
  onSave: (l: InvestmentLedger) => boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<InvestmentEntry[]>([]),
    [errors, setErrors] = useState<string[]>([]),
    [notice, setNotice] = useState("");
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const descriptions = ledger.dimeBankDescriptions ?? [];
  const candidates = [
    ...new Set(
      transactions
        .filter(
          (t) =>
            t.accountId === "scb-main" && t.direction && /\b(KKB|KKP)\b|Dime/i.test(t.description),
        )
        .map((t) => t.description),
    ),
  ].filter((d) => !descriptions.includes(d));
  const transfers = brokerBankTransfers(transactions, ledger);
  const deposits = transfers
      .filter((t) => t.direction === "in")
      .reduce((s, t) => s + t.transaction.amount, 0),
    withdrawals = transfers
      .filter((t) => t.direction === "out")
      .reduce((s, t) => s + t.transaction.amount, 0);
  function link(t: Transaction, id: string) {
    const entry = ledger.entries.find((e) => e.id === id);
    if (entry?.cashFlow === "fx") return;
    if (entry && (t.direction === "out" ? entry.side !== "Deposit" : entry.side !== "Withdrawal"))
      return;
    onSave({
      ...ledger,
      fundingLinks: [
        ...(ledger.fundingLinks ?? []).filter((l) => l.bankTransactionId !== t.id),
        ...(id ? [{ bankTransactionId: t.id, entryId: id }] : []),
      ],
    });
  }
  async function read(file: File) {
    try {
      if (file.size > 5 * 1024 * 1024) {
        setErrors([tr("ไฟล์ต้องไม่เกิน 5 MB")]);
        setPreview([]);
        return;
      }
      const parsed = parseBrokerCashCsv(await file.text(), file.name);
      const plan = brokerCashImportPlan(ledger.entries, parsed.entries);
      setIncluded(
        new Set(plan.added.filter((e) => !plan.possibleDuplicates.includes(e)).map((e) => e.id)),
      );
      setPreview(parsed.entries);
      setErrors(parsed.errors);
      setNotice("");
    } catch {
      setErrors([tr("อ่านไฟล์ไม่สำเร็จ กรุณาตรวจว่าเป็น CSV ตามแม่แบบ")]);
      setPreview([]);
    }
  }
  const pending = brokerCashImportPlan(ledger.entries, preview);
  const selected = pending.added.filter((e) => included.has(e.id));
  return (
    <section className="panel broker-workspace">
      <div className="panel-heading">
        <div>
          <h2>{tr("เงินเข้า–ออก Dime")}</h2>
          <p>{tr("ติดตามเงินโอนของตัวเอง แยกจากกำไรลงทุนและค่าใช้จ่าย")}</p>
        </div>
        <button className="button secondary" onClick={() => file.current?.click()}>
          {tr("นำเข้าเงินสด CSV เพิ่มเติม")}
        </button>
        <input
          ref={file}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void read(f);
            e.target.value = "";
          }}
        />
      </div>
      <div className="broker-funding-metrics">
        <div>
          <span>{tr("SCB → Dime")}</span>
          <strong className="positive">{money(deposits, hidden, true)}</strong>
        </div>
        <div>
          <span>{tr("Dime → SCB")}</span>
          <strong>{money(withdrawals, hidden, true)}</strong>
        </div>
        <div>
          <span>{tr("เงินโอนสุทธิจาก SCB")}</span>
          <strong>{money(deposits - withdrawals, hidden, true)}</strong>
        </div>
      </div>
      <p className="footnote">
        {tr(
          "ยอดนี้เป็นหลักฐานฝั่ง SCB ใน THB ไม่ใช่ยอดคงเหลือ Dime และไม่เพิ่มรายการฝากพอร์ตซ้ำ จับคู่กับเงินฝากเดิมเพื่อเชื่อมหลักฐานได้ แม้คนละสกุลเงิน",
        )}
      </p>
      {!!candidates.length && (
        <details>
          <summary>{tr("ยืนยันผู้รับโอนที่เป็น Dime ของฉัน")}</summary>
          <p className="footnote">
            {tr(
              "เลือกเฉพาะบัญชีของคุณ ระบบจะจัดรายการชื่อนี้เป็นโอนภายในทั้งรายการเดิมและครั้งถัดไป",
            )}
          </p>
          <div className="broker-beneficiaries">
            {candidates.map((d) => (
              <div key={d}>
                <span>{hidden ? "••••" : d}</span>
                <button
                  className="button secondary"
                  onClick={() => onSave({ ...ledger, dimeBankDescriptions: [...descriptions, d] })}
                >
                  {tr("บัญชี Dime ของฉัน")}
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
      {descriptions.length > 0 && (
        <details>
          <summary>
            {tr("ผู้รับโอน Dime ที่ยืนยันแล้ว")}
            {" · "}
            {descriptions.length}
          </summary>
          <div className="broker-beneficiaries">
            {descriptions.map((d) => (
              <div key={d}>
                <span>{hidden ? "••••" : d}</span>
                <button
                  className="text-button"
                  onClick={() =>
                    onSave({
                      ...ledger,
                      dimeBankDescriptions: descriptions.filter((s) => s !== d),
                      fundingLinks: (ledger.fundingLinks ?? []).filter(
                        (l) =>
                          !transactions.some(
                            (t) => t.id === l.bankTransactionId && t.description === d,
                          ),
                      ),
                    })
                  }
                >
                  {tr("หยุดใช้กฎนี้")}
                </button>
              </div>
            ))}
          </div>
          <p className="footnote">
            {tr(
              "หยุดกฎแล้ว รายการที่จัดเป็นโอนภายในไว้จะคงประเภทเดิม คุณแก้ประเภทได้จากหน้ารายการ",
            )}
          </p>
        </details>
      )}
      {transfers.length > 0 ? (
        <details open>
          <summary>
            {tr("รายการโอนและการจับคู่เงินฝาก")}
            {" · "}
            {transfers.length}
          </summary>
          <div className="broker-transfer-list">
            {transfers.map(({ transaction: t, direction, funding }) => (
              <article key={t.id}>
                <div>
                  <time>{t.date}</time>
                  <strong>{tr(direction === "in" ? "SCB → Dime" : "Dime → SCB")}</strong>
                  <span>{hidden ? "••••" : t.description}</span>
                </div>
                <strong className={direction === "in" ? "positive" : "negative"}>
                  {money(t.amount, hidden, true)}
                </strong>
                <label>
                  {tr("จับคู่รายการพอร์ต")}
                  <select
                    aria-label={tr("จับคู่รายการพอร์ต") + " " + t.date + " " + t.id}
                    value={funding?.id ?? ""}
                    onChange={(e) => link(t, e.target.value)}
                  >
                    <option value="">{tr("ยังไม่จับคู่")}</option>
                    {ledger.entries
                      .filter(
                        (e) =>
                          e.side === (direction === "in" ? "Deposit" : "Withdrawal") &&
                          e.cashFlow !== "fx" &&
                          (!(ledger.fundingLinks ?? []).some((l) => l.entryId === e.id) ||
                            e.id === funding?.id),
                      )
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.time.slice(0, 10)} ·{" "}
                          {hidden
                            ? "••••"
                            : e.quantity.toLocaleString("en-US", { maximumFractionDigits: 8 })}{" "}
                          {e.currency}
                        </option>
                      ))}
                  </select>
                </label>
                {funding && (
                  <small>
                    {tr("เชื่อมหลักฐานแล้ว ไม่เพิ่มเงินฝากซ้ำ")}
                    {funding.currency !== "THB" && !hidden
                      ? " · " +
                        (t.amount / 100 / funding.quantity).toFixed(4) +
                        " THB/" +
                        funding.currency
                      : ""}
                  </small>
                )}
              </article>
            ))}
          </div>
        </details>
      ) : (
        <p className="source-note">
          {tr("ยังไม่มีรายการ SCB ที่ยืนยันว่าโอนไป–กลับ Dime นำเข้า SCB แล้วเลือกผู้รับโอนด้านบน")}
        </p>
      )}
      <details className="broker-import-help">
        <summary>{tr("รูปแบบไฟล์เงินสดและการแลกเงิน")}</summary>
        <p>
          {tr(
            "ใช้ CSV ตามแม่แบบ: Deposit, Withdrawal หรือ FX โดย FX ระบุสกุลต้นทางและจำนวนปลายทางจริง ค่าธรรมเนียมเป็นสกุลต้นทาง",
          )}
        </p>
        <p>
          {tr(
            "ยังไม่รองรับ PDF Dime อัตโนมัติ ต้องตรวจรูปแบบไฟล์จริงก่อน ตัวอย่างในแม่แบบเป็นข้อมูลสมมติ",
          )}
        </p>
        <button
          className="button secondary"
          onClick={() =>
            downloadFile(
              "dime-cash-template.csv",
              "\uFEFF" + BROKER_CASH_TEMPLATE,
              "text/csv;charset=utf-8",
            )
          }
        >
          {tr("ดาวน์โหลดแม่แบบ Dime CSV")}
        </button>
      </details>
      {!!errors.length && (
        <div role="alert" className="invest-warning">
          {errors.map((e, i) => (
            <p key={i}>{tr(e)}</p>
          ))}
        </div>
      )}
      {preview.length > 0 && (
        <div className="broker-import-preview">
          <h3>{tr("ตรวจสอบก่อนนำเข้า")}</h3>
          <p>
            {tr("รายการใหม่")}
            {" " + pending.added.length + " · "}
            {tr("รายการซ้ำ")}
            {" " + pending.duplicates}
          </p>
          {!!pending.possibleDuplicates.length && (
            <p className="source-note">
              {tr(
                "พบยอดและสกุลเงินตรงกับรายการเดิมภายใน 3 วัน จึงยังไม่เลือกนำเข้า กรุณาตรวจว่าเป็นเงินก้อนเดียวกันหรือไม่",
              )}
            </p>
          )}
          <div className="broker-table-scroll">
            <table className="broker-table">
              <thead>
                <tr>
                  {[
                    "เลือกนำเข้า",
                    "วันที่",
                    "ประเภท",
                    "สกุลเงิน",
                    "จำนวนเงิน",
                    "ค่าธรรมเนียม",
                    "หลักฐาน",
                  ].map((h) => (
                    <th key={h}>{tr(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={tr("เลือกนำเข้า") + " " + e.time + " " + e.currency}
                        disabled={!pending.added.includes(e)}
                        checked={pending.added.includes(e) && included.has(e.id)}
                        onChange={(event) =>
                          setIncluded((old) => {
                            const next = new Set(old);
                            if (event.target.checked) next.add(e.id);
                            else next.delete(e.id);
                            return next;
                          })
                        }
                      />
                      {pending.possibleDuplicates.includes(e) && (
                        <small>{tr("อาจเป็นเงินฝากเดิม")}</small>
                      )}
                      {!pending.added.includes(e) && <small>{tr("รายการซ้ำ")}</small>}
                    </td>
                    <td>{e.time.slice(0, 10)}</td>
                    <td>
                      {e.cashFlow === "fx" ? "FX · " : ""}
                      {tr(e.side === "Deposit" ? "ฝากเงิน" : "ถอนเงิน")}
                    </td>
                    <td>{e.currency}</td>
                    <td>
                      {hidden
                        ? "••••"
                        : e.quantity.toLocaleString("en-US", { maximumFractionDigits: 8 })}
                    </td>
                    <td>{hidden ? "••••" : e.commission}</td>
                    <td>{hidden ? "••••" : e.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="broker-import-actions">
            <button
              className="button secondary"
              onClick={() => {
                setPreview([]);
                setErrors([]);
              }}
            >
              {tr("ยกเลิก")}
            </button>
            <button
              className="button primary"
              disabled={!!errors.length || !selected.length}
              onClick={() => {
                if (onSave({ ...ledger, entries: [...ledger.entries, ...selected] })) {
                  setPreview([]);
                  setErrors([]);
                  setNotice(tr("นำเข้ากระแสเงินสด Dime แล้ว"));
                }
              }}
            >
              {tr("ยืนยันนำเข้าเงินสด")}
              {" · " + selected.length}
            </button>
          </div>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}

"use client";
import { tr } from "@/lib/i18n";
import { useMemo, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { downloadFile } from "@/features/finance/services/repository";
import { validIsoDate } from "@/features/finance/services/csv";
import type { Holding, Transaction } from "@/features/finance/types";
import type { InvestmentEntry, InvestmentLedger, InvestmentAsset } from "../types";
import {
  assetKey,
  EMPTY_LEDGER,
  exportInvestmentCsv,
  isInvestmentEntry,
  mergeInvestmentEntries,
  parseInvestmentCsv,
  positions,
  portfolioSummary,
  SIDES,
} from "../services/ledger";
import { ManualHoldingsWorkspace } from "./investment-workspace";
import { PortfolioChart } from "./portfolio-chart";
import { BrokerWorkspace } from "./broker-workspace";
import { PortfolioReconciliation } from "./portfolio-reconciliation";
import { InvestmentCurrency, DualAmount } from "./dual-amount";
import { FxControls } from "./fx-controls";
import { RealizedProfitPanel } from "./realized-profit-panel";
const num = (n: number, hidden = false, digits = 12) =>
  hidden ? "••••" : new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);
const amount = (n: number | undefined, currency: string, hidden: boolean) =>
  n === undefined
    ? "—"
    : hidden
      ? "••••"
      : new Intl.NumberFormat("en-US", {
          style: "currency",
          currency,
          maximumFractionDigits: 2,
        }).format(Math.abs(n) < 0.005 ? 0 : n);
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
/** A personal, currency-aware trade journal alongside existing manual THB snapshots. */
export function InvestmentWorkspace({
  ledger = EMPTY_LEDGER,
  transactions = [],
  holdings,
  hidden,
  onSave,
  onSaveHoldings,
}: {
  ledger?: InvestmentLedger;
  transactions?: Transaction[];
  holdings: Holding[];
  hidden: boolean;
  onSave: (ledger: InvestmentLedger) => boolean;
  onSaveHoldings: (holdings: Holding[]) => void;
}) {
  const [currency, setCurrency] = useState(
      ledger.entries[0]?.currency || ledger.assets[0]?.currency || "THB",
    ),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [tab, setTab] = useState("assets"),
    [selected, setSelected] = useState<string | null>(null),
    [editing, setEditing] = useState<InvestmentEntry | null>(null),
    [assetEdit, setAssetEdit] = useState<InvestmentAsset | null>(null),
    [importing, setImporting] = useState(false),
    [notice, setNotice] = useState(""),
    [removed, setRemoved] = useState<InvestmentEntry | null>(null);
  const all = useMemo(() => positions(ledger), [ledger]);
  const stats = useMemo(() => portfolioSummary(ledger, currency), [ledger, currency]);
  const currencies = [
    ...new Set([
      currency,
      ...ledger.entries.map((e) => e.currency),
      ...ledger.assets.map((a) => a.currency),
      ...Object.keys(ledger.openingCash ?? {}),
    ]),
  ].sort();
  const group = all.filter((p) => p.currency === currency),
    incomplete = group.filter((p) => p.incomplete);
  const visible = group.filter(
    (p) =>
      (filter === "all" ||
        (filter === "open"
          ? p.quantity !== 0
          : filter === "closed"
            ? p.quantity === 0 && p.entries.length > 0
            : p.incomplete || p.reviewRequired || p.shortEntries.length > 0)) &&
      `${p.symbol} ${p.name} ${p.note}`.toLowerCase().includes(query.toLowerCase()),
  );
  const entries = ledger.entries
    .filter(
      (e) =>
        e.currency === currency &&
        (tab === "cash" ? e.symbol === "$CASH" : e.symbol !== "$CASH") &&
        `${e.symbol} ${e.note}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => b.time.localeCompare(a.time));
  const detail = all.find((p) => assetKey(p) === selected);
  function newEntry(symbol = "", side: InvestmentEntry["side"] = "Buy", curr = currency) {
    setEditing({
      id: crypto.randomUUID(),
      symbol,
      side,
      quantity: 0,
      price: 0,
      commission: 0,
      time: today() + "T00:00:00",
      currency: curr,
      note: "",
    });
  }
  function saveEntry(entry: InvestmentEntry): boolean {
    if (
      entry.side === "Opening" &&
      ledger.entries.some(
        (e) =>
          e.id !== entry.id &&
          assetKey(e) === assetKey(entry) &&
          (e.side === "Buy" || e.side === "Sell") &&
          e.time <= entry.time,
      )
    ) {
      setNotice(tr("ยอดหุ้นยกมาต้องลงวันที่ก่อนรายการซื้อขายแรกของหุ้นนี้"));
      return false;
    }
    const next = {
      ...ledger,
      entries: ledger.entries.some((e) => e.id === entry.id)
        ? ledger.entries.map((e) => (e.id === entry.id ? entry : e))
        : [...ledger.entries, entry],
    };
    const previous = new Set(all.filter((p) => p.incomplete).map(assetKey));
    if (positions(next).some((p) => p.incomplete && !previous.has(assetKey(p)))) {
      setNotice(tr("จำนวนหุ้นไม่พอสำหรับการขาย กรุณาเพิ่มประวัติซื้อหรือยอดยกมาก่อน"));
      return false;
    }
    if (onSave(next)) {
      setEditing(null);
      setCurrency(entry.currency);
      setNotice(tr("บันทึกรายการแล้ว"));
      return true;
    }
    return false;
  }
  function saveAsset(asset: InvestmentAsset) {
    if (
      onSave({
        ...ledger,
        assets: [...ledger.assets.filter((a) => assetKey(a) !== assetKey(asset)), asset],
      })
    ) {
      setAssetEdit(null);
      setCurrency(asset.currency);
    }
  }
  function removeEntry(entry: InvestmentEntry) {
    if (
      onSave({
        ...ledger,
        entries: ledger.entries.filter((e) => e.id !== entry.id),
        fundingLinks: ledger.fundingLinks?.filter((l) => l.entryId !== entry.id),
      })
    ) {
      setRemoved(entry);
      setEditing(null);
      setNotice(tr("ลบรายการแล้ว สามารถกู้คืนได้ด้านล่าง"));
    }
  }
  const exportEntries = (rows: InvestmentEntry[], name = "moneta-investments") =>
    downloadFile(`${name}.csv`, exportInvestmentCsv(rows), "text/csv;charset=utf-8");
  return (
    <InvestmentCurrency quote={ledger.referenceFx}>
      <div className="investment-workspace">
        <div className="invest-toolbar">
          <div className="invest-label">
            <Icon name="trending" size={18} />
            <span>{tr("บันทึกการลงทุนของฉัน")}</span>
            <span className="invest-count">
              {tr(all.length)}
              {tr(" สินทรัพย์")}
            </span>
          </div>
          <div className="invest-actions">
            <button
              className="button secondary"
              onClick={() => exportEntries(ledger.entries)}
              disabled={!ledger.entries.length}
            >
              <Icon name="download" size={16} />
              {tr("ส่งออก CSV")}
            </button>
            <button className="button secondary" onClick={() => setImporting(true)}>
              <Icon name="upload" size={16} />
              {tr("นำเข้า CSV")}
            </button>
            <button className="button primary" onClick={() => newEntry()}>
              <Icon name="plus" size={16} />
              {tr("บันทึกซื้อ / ขาย")}
            </button>
          </div>
        </div>
        <div className="invest-currency">
          <label>
            {tr("สกุลเงิน")}
            {tr(" ")}
            <select
              aria-label={tr("สกุลเงินที่แสดง")}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {tr(currencies.map((c) => <option key={c}>{tr(c)}</option>))}
            </select>
          </label>
          <p>{tr("สมุดรายการตามสกุลต้นฉบับ · ยอดหลักแสดง THB พร้อม USD")}</p>
          <label>
            {tr("ประเภทสถานะ")}
            <select
              aria-label={tr("วิธีคำนวณพอร์ต")}
              value={ledger.positionMode ?? "signed"}
              onChange={(e) =>
                onSave({ ...ledger, positionMode: e.target.value as "signed" | "long-only" })
              }
            >
              <option value="signed">{tr("Long / Short ตามจำนวนหุ้นในไฟล์")}</option>
              <option value="long-only">{tr("ถือหุ้นอย่างเดียว \u00B7 ตรวจยอดขายเกิน")}</option>
            </select>
          </label>
          <label>
            {tr("วิธีจับคู่ต้นทุน")}
            <select
              aria-label={tr("วิธีจับคู่ต้นทุน")}
              value={ledger.costMethod ?? "average"}
              onChange={(e) =>
                onSave({ ...ledger, costMethod: e.target.value as "fifo" | "average" })
              }
            >
              <option value="average">{tr("ต้นทุนเฉลี่ยถ่วงน้ำหนัก")}</option>
              <option value="fifo">{tr("FIFO · ซื้อก่อนขายก่อน")}</option>
            </select>
          </label>
        </div>
        <FxControls
          ledger={ledger}
          onSave={onSave}
          onRelabel={(next, c) => {
            if (onSave(next)) {
              setCurrency(c);
              return true;
            }
            return false;
          }}
        />
        <div className="invest-metrics">
          <div className="invest-featured realized-featured">
            <span>{tr("กำไรที่รับรู้สะสม")}</span>
            <strong className={stats.realized < 0 ? "negative" : "invest-gain"}>
              <DualAmount
                value={
                  ledger.entries.length ||
                  ledger.assets.length ||
                  ledger.openingCash?.[currency] !== undefined
                    ? stats.realized
                    : undefined
                }
                currency={currency}
                hidden={hidden}
              />
            </strong>
            <small>{tr("กำไรจากหุ้นที่ขายแล้วสะสมไว้ แม้จำนวนหุ้นคงเหลือเป็นศูนย์")}</small>
            <div className="invest-summary">
              <span>
                {tr("ปันผลสุทธิแยกต่างหาก ")}
                <DualAmount value={stats.dividends} currency={currency} hidden={hidden} />
              </span>
              <span>
                {tr(
                  stats.hasShortHistory || stats.reviewRequired || stats.partial
                    ? "บางรายการยังรอตรวจ ดูแยกกำไรรายหุ้นด้านล่าง"
                    : "เงินขายสุทธิ − ต้นทุนหุ้นที่ขาย",
                )}
              </span>
            </div>
          </div>
          <div className="metric">
            <span>
              {tr(
                stats.reviewRequired
                  ? "มูลค่าจาก CSV · มีรายการรอตรวจ"
                  : stats.estimated
                    ? "มูลค่าพอร์ตประมาณการ"
                    : "มูลค่าพอร์ตตามราคาที่บันทึก",
              )}
            </span>
            <strong>
              <DualAmount value={stats.value} currency={currency} hidden={hidden} />
            </strong>
            <small>{tr("เงินสดจากรายการ + มูลค่าหุ้นคงเหลือตามไฟล์")}</small>
          </div>
          <div className="metric metric-highlight">
            <span>
              {tr(
                stats.hasShortHistory || stats.reviewRequired
                  ? "กำไรรวมตามไฟล์ · รอตรวจจำนวนหุ้น"
                  : stats.partial
                    ? "กำไรรวมที่คำนวณได้"
                    : "กำไรทั้งหมด",
              )}
            </span>
            <strong className={stats.profit < 0 ? "negative" : "invest-gain"}>
              <DualAmount value={stats.profit} currency={currency} hidden={hidden} />
            </strong>
            <small>
              {tr("รับรู้ + ยังไม่ขาย + ปันผลสุทธิ ")}
              {tr(amount(stats.dividends, currency, hidden))}
            </small>
          </div>
          <div className="metric">
            <span>{tr("เงินสดจากรายการ")}</span>
            <strong>
              <DualAmount value={stats.cash} currency={currency} hidden={hidden} />
            </strong>
            <small>
              {tr("ยอดตั้งต้น + ฝาก + ขาย + ปันผล \u2212 ซื้อ \u2212 ถอน \u2212 ค่าธรรมเนียม")}
            </small>
          </div>
          <div className="metric">
            <span>{tr("มูลค่าหุ้นคงเหลือ")}</span>
            <strong>
              <DualAmount value={stats.securities} currency={currency} hidden={hidden} />
            </strong>
            <small>
              {tr("ต้นทุนคงเหลือ ")}
              {tr(amount(stats.cost, currency, hidden))}
            </small>
          </div>
          <div className="metric">
            <span>{tr("กำไร / ขาดทุนที่ยังไม่ขาย")}</span>
            <strong className={stats.unrealized < 0 ? "negative" : "invest-gain"}>
              <DualAmount value={stats.unrealized} currency={currency} hidden={hidden} />
            </strong>
            <small>{tr("มูลค่าหุ้น \u2212 ต้นทุนคงเหลือ")}</small>
          </div>
        </div>
        <RealizedProfitPanel
          ledger={ledger}
          currency={currency}
          hidden={hidden}
          onOpenAsset={setSelected}
          onEditEntry={(id) => {
            const e = ledger.entries.find((e) => e.id === id);
            if (e) setEditing(e);
          }}
        />
        <PortfolioReconciliation ledger={ledger} currency={currency} hidden={hidden} />
        <BrokerWorkspace
          ledger={ledger}
          transactions={transactions}
          hidden={hidden}
          onSave={onSave}
        />
        <details className="invest-audit">
          <summary>{tr("เงินสดเริ่มต้นและการคำนวณมูลค่าพอร์ต")}</summary>
          <p>
            {tr(
              "CSV ไม่ระบุยอดเงินสดก่อนรายการแรก ระบบใช้ 0 จนกว่าคุณจะตั้งค่า \u00B7 ยอดตั้งต้นเพิ่มมูลค่าพอร์ตและเงินทุนเท่ากัน ไม่เพิ่มกำไร",
            )}
          </p>
          <OpeningCashForm
            key={currency}
            currency={currency}
            value={ledger.openingCash?.[currency] ?? 0}
            onSave={(value) =>
              onSave({ ...ledger, openingCash: { ...ledger.openingCash, [currency]: value } })
            }
          />
        </details>
        {tr(
          !!incomplete.length && (
            <div className="invest-warning">
              <Icon name="help" size={18} />
              <p>
                <strong>
                  {tr("ตรวจประวัติ ")}
                  {tr(incomplete.map((p) => p.symbol.split(":").at(-1)).join(", "))}
                </strong>
                <br />
                {tr(
                  "โหมดถือหุ้นอย่างเดียว: บางรอบขายเกินยอดที่มี กำไรจึงรวมเฉพาะรอบที่มีต้นทุนครบ ยอดขายสุทธิที่รอตรวจ ",
                )}
                {tr(amount(stats.unknownCostProceeds, currency, hidden))}
                {tr(" \u00B7 เปลี่ยนเป็น Long / Short หากประวัตินี้รวมสถานะขายชอร์ต")}
              </p>
            </div>
          ),
        )}
        {tr(
          ledger.positionMode !== "long-only" &&
            all.some((p) => p.currency === currency && p.shortEntries.length > 0) && (
              <details className="invest-audit">
                <summary>{tr("ตรวจช่วงที่จำนวนหุ้นติดลบ (คำนวณเป็น Short ตามไฟล์)")}</summary>
                <p>
                  {tr(
                    "ใช้จำนวนหุ้นตามประวัติและต้นทุนเฉลี่ยถ่วงน้ำหนัก สถานะติดลบเป็นหนี้หุ้น และซื้อกลับจะรับรู้กำไร / ขาดทุน ไม่เติมรายการซื้อขึ้นเอง",
                  )}
                </p>
                {tr(
                  group
                    .filter((p) => p.shortEntries.length)
                    .map((p) => (
                      <div key={assetKey(p)}>
                        <strong>{tr(p.symbol)}</strong>
                        <span>
                          {tr(p.shortEntries.length)}
                          {tr(" ช่วงเปิด Short \u00B7 กำไรรับรู้")}
                          {tr(" ")}
                          {tr(amount(p.realized, currency, hidden))}
                        </span>
                      </div>
                    )),
                )}
                <p>
                  {tr("กำไรรวมจากรายการ ")}
                  {tr(amount(stats.profit, currency, hidden))}
                  {tr(" \u00B7 ตรวจกลับด้วยมูลค่าพอร์ต \u2212 เงินทุนสุทธิ ")}
                  {tr(amount(stats.returnFromFlows, currency, hidden))}
                </p>
              </details>
            ),
        )}
        <PortfolioChart ledger={ledger} currency={currency} hidden={hidden} />
        {tr(
          notice && (
            <div className="invest-notice" role="status">
              {tr(notice)}
              <button
                className="icon-button"
                aria-label={tr("ปิดข้อความ")}
                onClick={() => setNotice("")}
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          ),
        )}
        {tr(
          removed && (
            <div className="invest-notice">
              <span>
                {tr("รายการที่ลบ: ")}
                {tr(removed.symbol)}
                {tr(" \u00B7 ")}
                {tr(SIDES[removed.side])}
              </span>
              <button
                className="button secondary"
                onClick={() => {
                  if (onSave({ ...ledger, entries: [...ledger.entries, removed] })) {
                    setRemoved(null);
                    setNotice(tr("กู้คืนรายการแล้ว"));
                  }
                }}
              >
                {tr("กู้คืนรายการ")}
              </button>
            </div>
          ),
        )}
        <section className="panel invest-panel">
          <div className="invest-list-head">
            <div className="segmented" aria-label={tr("มุมมองการลงทุน")}>
              {tr(
                [
                  ["assets", tr("รายชื่อหุ้น")],
                  ["history", tr("ประวัติทั้งหมด")],
                  ["cash", tr("ฝาก / ถอน")],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={tab === id}
                    className={tab === id ? "active" : ""}
                    onClick={() => setTab(id)}
                  >
                    {tr(label)}
                  </button>
                )),
              )}
            </div>
            <button
              className="text-button"
              onClick={() => setAssetEdit({ symbol: "", currency, name: "", note: "" })}
            >
              <Icon name="plus" size={16} />
              {tr("เพิ่มหุ้นติดตาม")}
            </button>
          </div>
          <div className="invest-filters">
            <label className="invest-search">
              <Icon name="search" size={17} />
              <input
                aria-label={tr("ค้นหาหุ้นหรือบันทึก")}
                placeholder={tr("ค้นหาชื่อหุ้น หรือบันทึก\u2026")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {tr(
              tab === "assets" && (
                <select
                  aria-label={tr("สถานะหุ้น")}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">{tr("หุ้นทั้งหมด")}</option>
                  <option value="open">{tr("ยังถืออยู่")}</option>
                  <option value="closed">{tr("ปิดสถานะแล้ว")}</option>
                  <option value="review">{tr("รอตรวจประวัติ")}</option>
                </select>
              ),
            )}
            <span className="muted">
              {tr(tab === "assets" ? visible.length : entries.length)}
              {tr(" รายการ")}
            </span>
          </div>
          {tr(
            tab === "assets" ? (
              <div className="invest-stock-list">
                {tr(
                  visible.map((p) => (
                    <button
                      key={assetKey(p)}
                      className="invest-stock-row"
                      onClick={() => setSelected(assetKey(p))}
                    >
                      <span className="invest-ticker">
                        {tr(p.symbol.split(":").at(-1)!.slice(0, 4))}
                      </span>
                      <span className="invest-stock-name">
                        <strong>{tr(p.name)}</strong>
                        <small>
                          {tr(p.symbol)}
                          {tr(" \u00B7 ")}
                          {tr(p.currency)}
                        </small>
                        {tr(p.note && <small className="invest-note-preview">{tr(p.note)}</small>)}
                        {p.reviewRequired && (
                          <small>{tr("รอตรวจหน่วย / จำนวน / ค่าธรรมเนียม")}</small>
                        )}
                      </span>
                      <span className="invest-stock-qty">
                        <strong>
                          {tr(p.incomplete ? tr("รอตรวจประวัติ") : num(p.quantity, hidden))}
                        </strong>
                        <small>
                          {tr(p.quantity === 0 ? tr("ปิดสถานะ / ติดตาม") : tr("หน่วยคงเหลือ"))}
                        </small>
                      </span>
                      <span className="invest-stock-value">
                        <strong
                          className={
                            p.quantity === 0
                              ? p.realized < 0
                                ? "negative"
                                : "positive"
                              : undefined
                          }
                        >
                          <DualAmount
                            value={p.quantity === 0 ? p.realized : p.marketValue}
                            currency={p.currency}
                            hidden={hidden}
                          />
                        </strong>
                        <small>
                          {tr(p.quantity === 0 ? "กำไรที่รับรู้สะสม" : "มูลค่าหุ้นคงเหลือตามไฟล์")}
                        </small>
                        <small
                          className={
                            p.unrealized !== undefined && p.unrealized < 0 ? "negative" : "positive"
                          }
                        >
                          {tr(
                            p.quantity === 0
                              ? tr("ขายแล้ว กำไรยังสะสมอยู่")
                              : p.unrealized === undefined
                                ? tr("ยังคำนวณไม่ได้")
                                : `${!hidden && p.unrealized >= 0 ? "+" : ""}${amount(p.unrealized, p.currency, hidden)}`,
                          )}
                        </small>
                        <small>
                          {tr(
                            p.price !== undefined
                              ? tr(`ราคาเอง ${p.priceDate}`)
                              : p.lastTime
                                ? tr(`ราคาในไฟล์ ${p.lastTime}`)
                                : tr("ยังไม่มีราคา"),
                          )}
                        </small>
                      </span>
                      <Icon name="right" size={17} />
                    </button>
                  )),
                )}
              </div>
            ) : (
              <EntryList entries={entries} hidden={hidden} onEdit={setEditing} />
            ),
          )}
          {tr(
            !(tab === "assets" ? visible.length : entries.length) && (
              <div className="empty-state">
                <Icon name="trending" size={32} />
                <h3>
                  {tr(
                    ledger.entries.length
                      ? tr("ไม่มีรายการตรงกับตัวกรอง")
                      : tr("เริ่มบันทึกพอร์ตของคุณ"),
                  )}
                </h3>
                <p>
                  {tr("นำเข้า Watchlist CSV หรือเพิ่มรายการซื้อขายด้วยตัวเอง")}
                  <br />
                  {tr("แต่ละหุ้นมีประวัติและบันทึกแยกกัน")}
                </p>
                <button className="button secondary" onClick={() => setImporting(true)}>
                  {tr("นำเข้า CSV")}
                </button>
              </div>
            ),
          )}
        </section>
        <p className="footnote">
          {tr(
            "บันทึกในเบราว์เซอร์นี้ \u00B7 สำรองทั้งหมดรวมโน้ตและราคาที่ตั้งเองได้ในหน้าตั้งค่า (JSON) \u00B7 เวลาใช้ตามไฟล์ต้นฉบับ",
          )}
        </p>
        <details className="invest-legacy">
          <summary>
            {tr("สินทรัพย์แบบกรอกยอดรวม (บาท) ")}
            <span>
              {tr(holdings.length)}
              {tr(" รายการ \u00B7 แยกจากสมุดซื้อขาย")}
            </span>
          </summary>
          <ManualHoldingsWorkspace holdings={holdings} hidden={hidden} onSave={onSaveHoldings} />
        </details>
        {tr(
          importing && (
            <ImportDialog
              ledger={ledger}
              hidden={hidden}
              onClose={() => setImporting(false)}
              onImport={(next, c) => {
                if (onSave(next)) {
                  setCurrency(c);
                  setImporting(false);
                  setNotice(tr("นำเข้าข้อมูลการลงทุนแล้ว"));
                }
              }}
            />
          ),
        )}
        {tr(
          detail && !editing && !assetEdit && (
            <Modal
              wide
              title={tr(`${detail.name} · ${detail.currency}`)}
              onClose={() => setSelected(null)}
            >
              <div className="invest-detail-actions">
                <span className="muted">{detail.symbol}</span>
                <button
                  className="button secondary"
                  onClick={() =>
                    setAssetEdit({
                      symbol: detail.symbol,
                      currency: detail.currency,
                      name: detail.name,
                      note: detail.note,
                      price: detail.price,
                      priceDate: detail.priceDate,
                      reviewRequired: detail.reviewRequired,
                      reviewReason: detail.reviewReason,
                    })
                  }
                >
                  <Icon name="edit" size={15} />
                  {tr("ราคาและบันทึกหุ้น")}
                </button>
                <button
                  className="button primary"
                  onClick={() => newEntry(detail.symbol, "Buy", detail.currency)}
                >
                  {tr("ซื้อ / ขาย")}
                </button>
              </div>
              <div className="invest-detail-grid">
                <div>
                  <small>{tr("จำนวนคงเหลือ")}</small>
                  <strong>
                    {tr(num(detail.quantity, hidden))}
                    {tr(detail.quantity < 0 ? " (Short)" : "")}
                  </strong>
                </div>
                <div>
                  <small>{tr("ต้นทุนเฉลี่ยต่อหน่วย")}</small>
                  <strong>
                    <DualAmount value={detail.average} currency={detail.currency} hidden={hidden} />
                  </strong>
                </div>
                <div>
                  <small>{tr("กำไร / ขาดทุนที่ขายแล้ว")}</small>
                  <strong>
                    <DualAmount
                      value={detail.realized}
                      currency={detail.currency}
                      hidden={hidden}
                    />
                  </strong>
                </div>
                <div>
                  <small>{tr("ปันผลสุทธิ")}</small>
                  <strong>
                    <DualAmount
                      value={detail.dividends}
                      currency={detail.currency}
                      hidden={hidden}
                    />
                  </strong>
                </div>
              </div>
              {tr(detail.note && <p className="invest-detail-note">{detail.note}</p>)}
              <div className="panel-heading">
                <h3>
                  {tr("ประวัติ ")}
                  {tr(detail.entries.length)}
                  {tr(" รายการ")}
                </h3>
                <button
                  className="text-button"
                  disabled={!detail.entries.length}
                  onClick={() =>
                    exportEntries(detail.entries, `moneta-${detail.symbol.replace(/[^\w-]/g, "-")}`)
                  }
                >
                  <Icon name="download" size={15} />
                  {tr("CSV หุ้นนี้")}
                </button>
              </div>
              <EntryList
                entries={[...detail.entries].reverse()}
                hidden={hidden}
                onEdit={setEditing}
              />
              {tr(!detail.entries.length && <p className="muted">{tr("ยังไม่มีการซื้อขาย")}</p>)}
            </Modal>
          ),
        )}
        {tr(
          editing && (
            <EntryEditor
              key={editing.id}
              entry={editing}
              existing={ledger.entries.some((e) => e.id === editing.id)}
              onSave={saveEntry}
              onClose={() => {
                setEditing(null);
                setNotice("");
              }}
              onDelete={removeEntry}
            />
          ),
        )}
        {tr(
          assetEdit && (
            <AssetEditor
              key={assetKey(assetEdit)}
              asset={assetEdit}
              locked={!!assetEdit.symbol}
              onSave={saveAsset}
              onClose={() => setAssetEdit(null)}
              onRemove={() => {
                if (
                  onSave({
                    ...ledger,
                    assets: ledger.assets.filter((a) => assetKey(a) !== assetKey(assetEdit)),
                  })
                ) {
                  setAssetEdit(null);
                  setSelected(null);
                }
              }}
              canRemove={
                !ledger.entries.some((e) => assetKey(e) === assetKey(assetEdit)) &&
                !!assetEdit.symbol
              }
            />
          ),
        )}
      </div>
    </InvestmentCurrency>
  );
}
/** Record explicit initial cash without counting it as earned profit. */
function OpeningCashForm({
  currency,
  value,
  onSave,
}: {
  currency: string;
  value: number;
  onSave: (value: number) => boolean;
}) {
  const [draft, setDraft] = useState(String(value)),
    [message, setMessage] = useState("");
  return (
    <form
      className="opening-cash-form"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = Number(draft);
        if (!draft.trim() || !Number.isFinite(parsed) || Math.abs(parsed) > 1e12) {
          setMessage(tr("กรอกจำนวนเงินให้ถูกต้อง"));
          return;
        }
        if (onSave(parsed)) setMessage(tr("บันทึกเงินสดเริ่มต้นแล้ว"));
      }}
    >
      <label>
        {tr("เงินสดก่อนรายการแรก (")}
        {tr(currency)}
        {tr(")")}
        <input inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} />
      </label>
      <button className="button secondary">{tr("บันทึกยอดตั้งต้น")}</button>
      {tr(message && <p role="status">{tr(message)}</p>)}
    </form>
  );
}
/** Compact, responsive history shared by portfolio and stock detail views. */
function EntryList({
  entries,
  hidden,
  onEdit,
}: {
  entries: InvestmentEntry[];
  hidden: boolean;
  onEdit: (e: InvestmentEntry) => void;
}) {
  const [limit, setLimit] = useState(30);
  return (
    <>
      <div className="invest-entry-list">
        {tr(
          entries.slice(0, limit).map((e) => (
            <button className="invest-entry" key={e.id} onClick={() => onEdit(e)}>
              <span className={`invest-side side-${e.side.toLowerCase()}`}>
                {tr(SIDES[e.side])}
              </span>
              <span className="invest-entry-name">
                <strong>{tr(e.symbol)}</strong>
                <small>{tr(e.time.replace("T", " "))}</small>
                {tr(e.note && <small className="invest-note-preview">{tr(e.note)}</small>)}
              </span>
              <span className="invest-entry-number">
                <strong>
                  {tr(
                    e.side === "Buy" || e.side === "Sell" || e.side === "Opening"
                      ? num(e.quantity, hidden) + " × " + amount(e.price, e.currency, hidden)
                      : amount(e.quantity, e.currency, hidden),
                  )}
                </strong>
                <small>
                  {tr(
                    e.side === "Buy" || e.side === "Sell" || e.side === "Opening"
                      ? tr(`ค่าธรรมเนียม ${amount(e.commission, e.currency, hidden)}`)
                      : e.currency,
                  )}
                </small>
              </span>
              <Icon name="edit" size={16} />
            </button>
          )),
        )}
      </div>
      {tr(
        entries.length > limit && (
          <button className="button secondary invest-more" onClick={() => setLimit(limit + 30)}>
            {tr("ดูเพิ่ม (")}
            {tr(entries.length - limit)}
            {tr(")")}
          </button>
        ),
      )}
    </>
  );
}
/** Stage a whole file and inspect currency, errors, and duplicate occurrences before commit. */
function ImportDialog({
  ledger,
  hidden,
  onClose,
  onImport,
}: {
  ledger: InvestmentLedger;
  hidden: boolean;
  onClose: () => void;
  onImport: (ledger: InvestmentLedger, currency: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(""),
    [fileName, setFileName] = useState(""),
    [currency, setCurrency] = useState(ledger.entries[0]?.currency || "THB"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const preview = useMemo(() => {
    if (!text) return null;
    try {
      return { ...parseInvestmentCsv(text, currency), fatal: "" };
    } catch (e) {
      return {
        entries: [],
        errors: [],
        assumedCurrency: 0,
        fatal: e instanceof Error ? e.message : tr("อ่านไฟล์ไม่ได้"),
      };
    }
  }, [text, currency]);
  const merged = mergeInvestmentEntries(ledger.entries, preview?.entries ?? []),
    next = { ...ledger, entries: [...ledger.entries, ...merged.added] };
  const grouped = positions({ entries: preview?.entries ?? [], assets: [] });
  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setText("");
    setBusy(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error(tr("ไฟล์ต้องไม่เกิน 5 MB"));
      setFileName(file.name);
      setText(await file.text());
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("อ่านไฟล์ไม่ได้"));
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }
  return (
    <Modal wide title={tr("นำเข้าประวัติการลงทุน")} onClose={onClose}>
      <div className="invest-upload">
        <Icon name="upload" size={28} />
        <h3>{tr("Watchlist CSV \u2192 สมุดลงทุน")}</h3>
        <p>
          {tr("รองรับซื้อ ขาย ปันผล ฝาก และถอน")}
          <br />
          {tr("ตรวจสอบก่อนเพิ่ม ข้อมูลเดิมยังอยู่ครบ")}
        </p>
        <button className="button primary" disabled={busy} onClick={() => input.current?.click()}>
          {tr(
            busy ? tr("กำลังอ่านไฟล์\u2026") : fileName ? tr("เลือกไฟล์อื่น") : tr("เลือกไฟล์ CSV"),
          )}
        </button>
        <input
          className="sr-only"
          aria-label={tr("ไฟล์ประวัติลงทุน CSV")}
          ref={input}
          type="file"
          accept=".csv,text/csv"
          onChange={read}
        />
        <small>{tr(fileName)}</small>
      </div>
      <label className="invest-import-currency">
        {tr("สกุลเงินเมื่อไฟล์ไม่ได้ระบุ")}
        {tr(" ")}
        <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option>{tr("USD")}</option>
          <option>{tr("THB")}</option>
          <option>{tr("EUR")}</option>
          <option>{tr("HKD")}</option>
          <option>{tr("JPY")}</option>
        </select>
      </label>
      {tr(
        !!preview?.assumedCurrency && (
          <p className="invest-warning">
            {tr("ไฟล์ไม่ระบุสกุลเงิน ")}
            {tr(preview.assumedCurrency)}
            {tr(" แถว ใช้ ")}
            {tr(currency)}
            {tr(" ตามที่เลือก กรุณาตรวจให้ตรงกับบัญชี")}
          </p>
        ),
      )}
      {tr(
        (error || preview?.fatal) && (
          <p className="error-message" role="alert">
            {tr(error || preview?.fatal)}
          </p>
        ),
      )}
      {tr(
        !!preview?.errors.length && (
          <div className="error-message" role="alert">
            <strong>
              {tr("ยังนำเข้าไม่ได้ มี ")}
              {tr(preview.errors.length)}
              {tr(" แถวที่ต้องแก้")}
            </strong>
            {tr(preview.errors.slice(0, 8).map((e) => <p key={e}>{tr(e)}</p>))}
          </div>
        ),
      )}
      {tr(
        preview && !preview.fatal && (
          <>
            <div className="invest-preview-counts">
              <strong>
                {tr(preview.entries.length)}
                {tr(" รายการถูกต้อง")}
              </strong>
              <span>
                {tr(grouped.length)}
                {tr(" สินทรัพย์")}
              </span>
              <span>
                {tr(preview.entries.filter((e) => e.symbol === "$CASH").length)}
                {tr(" ฝาก / ถอน")}
              </span>
              <span>
                {tr(merged.duplicates)}
                {tr(" รายการซ้ำที่ข้าม")}
              </span>
            </div>
            <p className="muted">{tr("แยกตามหุ้น \u00B7 ปันผลเป็นจำนวนเงิน ไม่เพิ่มจำนวนหุ้น")}</p>
            <div className="invest-preview-list">
              {tr(
                grouped.map((p) => (
                  <div key={assetKey(p)}>
                    <strong>{tr(p.symbol)}</strong>
                    <span>
                      {tr(p.entries.length)}
                      {tr(" รายการ")}
                    </span>
                    <span>
                      {tr(
                        p.incomplete ? tr("รอตรวจประวัติ") : tr(`${num(p.quantity, hidden)} หน่วย`),
                      )}
                    </span>
                    <small>{tr(p.currency)}</small>
                  </div>
                )),
              )}
            </div>
            <p className="footnote">
              {tr(
                "ค่าธรรมเนียมรวมในต้นทุน \u00B7 หากขายเกินยอดซื้อ ระบบเก็บประวัติและเว้นกำไรไว้ให้ตรวจสอบ",
              )}
            </p>
          </>
        ),
      )}
      <div className="modal-actions">
        <button className="button secondary" onClick={onClose}>
          {tr("ยกเลิก")}
        </button>
        <button
          className="button primary"
          disabled={
            !preview || !!preview.fatal || !!preview.errors.length || !merged.added.length || busy
          }
          onClick={() => onImport(next, currency)}
        >
          {tr("นำเข้า ")}
          {tr(merged.added.length)}
          {tr(" รายการ")}
        </button>
      </div>
    </Modal>
  );
}
/** Add or correct a dated journal entry without sending orders to a broker. */
function EntryEditor({
  entry,
  existing,
  onClose,
  onSave,
  onDelete,
}: {
  entry: InvestmentEntry;
  existing: boolean;
  onClose: () => void;
  onSave: (e: InvestmentEntry) => boolean;
  onDelete: (e: InvestmentEntry) => void;
}) {
  const [draft, setDraft] = useState(entry),
    [qty, setQty] = useState(entry.quantity ? String(entry.quantity) : ""),
    [price, setPrice] = useState(entry.price ? String(entry.price) : ""),
    [fee, setFee] = useState(String(entry.commission)),
    [error, setError] = useState(""),
    [deleting, setDeleting] = useState(false);
  const trade = draft.side === "Buy" || draft.side === "Sell" || draft.side === "Opening",
    cash = draft.side === "Deposit" || draft.side === "Withdrawal";
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = {
      ...draft,
      symbol: cash ? "$CASH" : draft.symbol.trim().toUpperCase(),
      quantity: Number(qty),
      price: trade ? Number(price) : 0,
      commission: Number(fee),
      currency: draft.currency.trim().toUpperCase(),
    };
    if (!qty.trim() || !fee.trim() || (trade && !price.trim()) || !isInvestmentEntry(next)) {
      setError(tr("ตรวจชื่อหุ้น วันที่ สกุลเงิน และตัวเลขให้ถูกต้อง"));
      return;
    }
    if (!onSave(next)) setError(tr("ยังบันทึกไม่ได้ ตรวจยอดหุ้นก่อนขายหรือข้อความพื้นที่จัดเก็บ"));
  }
  return (
    <Modal
      title={tr(existing ? tr("แก้ไขรายการลงทุน") : tr("บันทึกรายการลงทุน"))}
      onClose={onClose}
    >
      <form className="form-grid" onSubmit={submit}>
        <label>
          {tr("ประเภท")}
          <select
            value={draft.side}
            onChange={(e) => {
              const side = e.target.value as InvestmentEntry["side"];
              setDraft({
                ...draft,
                side,
                symbol:
                  side === "Deposit" || side === "Withdrawal"
                    ? "$CASH"
                    : draft.symbol === "$CASH"
                      ? ""
                      : draft.symbol,
              });
            }}
          >
            {tr(
              Object.entries(SIDES).map(([v, l]) => (
                <option key={v} value={v}>
                  {tr(l)}
                </option>
              )),
            )}
          </select>
        </label>
        <label>
          {tr("สกุลเงิน")}
          <input
            required
            maxLength={3}
            pattern="[A-Za-z]{3}"
            value={draft.currency}
            onChange={(e) => setDraft({ ...draft, currency: e.target.value.toUpperCase() })}
          />
        </label>
        <label className="full">
          {tr("ชื่อหุ้นพร้อมตลาด เช่น NASDAQ:NVDA")}
          <input
            autoFocus
            required
            disabled={cash}
            maxLength={80}
            value={cash ? "$CASH" : draft.symbol}
            onChange={(e) => setDraft({ ...draft, symbol: e.target.value.toUpperCase() })}
          />
        </label>
        <label className="full">
          {tr("วันที่และเวลาตามบันทึก")}
          <input
            type="datetime-local"
            step="1"
            required
            value={draft.time}
            onChange={(e) =>
              setDraft({
                ...draft,
                time: e.target.value.length === 16 ? e.target.value + ":00" : e.target.value,
              })
            }
          />
        </label>
        <label>
          {tr(trade ? tr("จำนวนหุ้น / หน่วย") : tr("จำนวนเงิน"))}
          <input
            required
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        {tr(
          trade && (
            <label>
              {tr("ราคาต่อหน่วย (")}
              {tr(draft.currency)}
              {tr(")")}
              <input
                required
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
          ),
        )}
        <label>
          {tr("ค่าธรรมเนียม (")}
          {tr(draft.currency)}
          {tr(")")}
          <input
            required
            inputMode="decimal"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </label>
        <label className="full">
          {tr("บันทึกของรายการ")}
          <textarea
            rows={3}
            maxLength={4000}
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          />
        </label>
        {tr(
          error && (
            <p className="error-message full" role="alert">
              {tr(error)}
            </p>
          ),
        )}
        {tr(
          existing && (
            <div className="full">
              {tr(
                deleting ? (
                  <div className="invest-warning">
                    <span>{tr("ยืนยันลบรายการนี้?")}</span>
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => onDelete(entry)}
                    >
                      {tr("ยืนยันลบ")}
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setDeleting(false)}
                    >
                      {tr("ยกเลิก")}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="text-button negative"
                    onClick={() => setDeleting(true)}
                  >
                    {tr("ลบรายการ")}
                  </button>
                ),
              )}
            </div>
          ),
        )}
        <p className="footnote full">
          {tr(
            draft.side === "Opening"
              ? tr("หุ้นยกมาลงวันที่ก่อนรายการซื้อขายแรก ใช้ราคาต้นทุนต่อหน่วย และไม่หักเงินสดซ้ำ")
              : tr("เป็นสมุดบันทึก ไม่มีการส่งคำสั่งซื้อขายจริง"),
          )}
        </p>
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button className="button primary">{tr("บันทึกรายการ")}</button>
        </div>
      </form>
    </Modal>
  );
}
/** Store per-stock research notes and an optional dated manual valuation. */
function AssetEditor({
  asset,
  locked,
  onSave,
  onClose,
  onRemove,
  canRemove,
}: {
  asset: InvestmentAsset;
  locked: boolean;
  onSave: (a: InvestmentAsset) => void;
  onClose: () => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const [draft, setDraft] = useState(asset),
    [price, setPrice] = useState(asset.price === undefined ? "" : String(asset.price)),
    [date, setDate] = useState(asset.priceDate || today()),
    [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const next = {
      ...draft,
      symbol: draft.symbol.trim().toUpperCase(),
      currency: draft.currency.trim().toUpperCase(),
      name: draft.name.trim() || draft.symbol.trim().toUpperCase(),
      price: price.trim() ? Number(price) : undefined,
      priceDate: price.trim() ? date : undefined,
    };
    if (
      !/^[A-Z0-9][A-Z0-9:._$\/-]{0,79}$/.test(next.symbol) ||
      !/^[A-Z]{3}$/.test(next.currency) ||
      (next.price !== undefined &&
        (!Number.isFinite(next.price) ||
          next.price < 0 ||
          next.price > 1e12 ||
          !validIsoDate(date)))
    ) {
      setError(tr("ตรวจชื่อหุ้น สกุลเงิน ราคา และวันที่ให้ถูกต้อง"));
      return;
    }
    onSave(next);
  }
  return (
    <Modal title={tr("ราคาและบันทึกหุ้น")} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <label>
          {tr("ชื่อหุ้นพร้อมตลาด")}
          <input
            autoFocus
            required
            disabled={locked}
            value={draft.symbol}
            onChange={(e) => setDraft({ ...draft, symbol: e.target.value.toUpperCase() })}
          />
        </label>
        <label>
          {tr("สกุลเงิน")}
          <input
            required
            disabled={locked}
            maxLength={3}
            value={draft.currency}
            onChange={(e) => setDraft({ ...draft, currency: e.target.value.toUpperCase() })}
          />
        </label>
        <label className="full">
          {tr("ชื่อที่แสดง")}
          <input
            maxLength={150}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          {tr("ราคาต่อหน่วยที่กรอกเอง")}
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label>
          {tr("วันที่ของราคา")}
          <input
            type="date"
            required={!!price.trim()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <p className="footnote full">{tr("เว้นราคาเพื่อกลับไปใช้ราคาซื้อขายล่าสุดในไฟล์")}</p>
        <label className="full account-checkbox">
          <input
            type="checkbox"
            checked={draft.reviewRequired ?? false}
            onChange={(e) => setDraft({ ...draft, reviewRequired: e.target.checked })}
          />
          {tr("ข้อมูลหุ้นนี้ยังรอตรวจหน่วย จำนวน หรือค่าธรรมเนียม")}
        </label>
        {draft.reviewRequired && (
          <label className="full">
            {tr("เหตุผลที่รอตรวจ")}
            <textarea
              rows={2}
              maxLength={2000}
              value={draft.reviewReason ?? ""}
              onChange={(e) => setDraft({ ...draft, reviewReason: e.target.value })}
            />
          </label>
        )}
        <label className="full">
          {tr("บันทึกของหุ้นนี้")}
          <textarea
            rows={4}
            maxLength={4000}
            placeholder={tr("แผนการลงทุน เหตุผลที่ซื้อ หรือสิ่งที่ต้องติดตาม")}
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          />
        </label>
        {tr(
          error && (
            <p className="error-message full" role="alert">
              {tr(error)}
            </p>
          ),
        )}
        {tr(
          canRemove && (
            <button type="button" className="text-button negative full" onClick={onRemove}>
              {tr("นำออกจากหุ้นติดตาม")}
            </button>
          ),
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button className="button primary">{tr("บันทึกข้อมูลหุ้น")}</button>
        </div>
      </form>
    </Modal>
  );
}

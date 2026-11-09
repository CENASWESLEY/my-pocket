"use client";

import { useMemo, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { downloadFile } from "@/features/finance/services/repository";
import { validIsoDate } from "@/features/finance/services/csv";
import type { Holding } from "@/features/finance/types";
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
  holdings,
  hidden,
  onSave,
  onSaveHoldings,
}: {
  ledger?: InvestmentLedger;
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
            : p.incomplete)) &&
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
  const realized = stats.realized;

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
      setNotice("ยอดหุ้นยกมาต้องลงวันที่ก่อนรายการซื้อขายแรกของหุ้นนี้");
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
      setNotice("จำนวนหุ้นไม่พอสำหรับการขาย กรุณาเพิ่มประวัติซื้อหรือยอดยกมาก่อน");
      return false;
    }
    if (onSave(next)) {
      setEditing(null);
      setCurrency(entry.currency);
      setNotice("บันทึกรายการแล้ว");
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
    if (onSave({ ...ledger, entries: ledger.entries.filter((e) => e.id !== entry.id) })) {
      setRemoved(entry);
      setEditing(null);
      setNotice("ลบรายการแล้ว สามารถกู้คืนได้ด้านล่าง");
    }
  }
  const exportEntries = (rows: InvestmentEntry[], name = "moneta-investments") =>
    downloadFile(`${name}.csv`, exportInvestmentCsv(rows), "text/csv;charset=utf-8");
  return (
    <div className="investment-workspace">
      <div className="invest-toolbar">
        <div className="invest-label">
          <Icon name="trending" size={18} />
          <span>บันทึกการลงทุนของฉัน</span>
          <span className="invest-count">{all.length} สินทรัพย์</span>
        </div>
        <div className="invest-actions">
          <button
            className="button secondary"
            onClick={() => exportEntries(ledger.entries)}
            disabled={!ledger.entries.length}
          >
            <Icon name="download" size={16} />
            ส่งออก CSV
          </button>
          <button className="button secondary" onClick={() => setImporting(true)}>
            <Icon name="upload" size={16} />
            นำเข้า CSV
          </button>
          <button className="button primary" onClick={() => newEntry()}>
            <Icon name="plus" size={16} />
            บันทึกซื้อ / ขาย
          </button>
        </div>
      </div>
      <div className="invest-currency">
        <label>
          สกุลเงิน{" "}
          <select
            aria-label="สกุลเงินที่แสดง"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <p>แสดงแยกสกุลเงิน · ไม่มีการแปลงอัตราแลกเปลี่ยน</p>
        <label>
          วิธีคำนวณ
          <select
            aria-label="วิธีคำนวณพอร์ต"
            value={ledger.positionMode ?? "signed"}
            onChange={(e) =>
              onSave({ ...ledger, positionMode: e.target.value as "signed" | "long-only" })
            }
          >
            <option value="signed">Long / Short ตามจำนวนหุ้นในไฟล์</option>
            <option value="long-only">ถือหุ้นอย่างเดียว · ตรวจยอดขายเกิน</option>
          </select>
        </label>
      </div>
      <div className="invest-metrics">
        <div className="invest-featured">
          <span>มูลค่าพอร์ตตามรายการ ({currency})</span>
          <strong>
            {amount(
              ledger.entries.length ||
                ledger.assets.length ||
                ledger.openingCash?.[currency] !== undefined
                ? stats.value
                : undefined,
              currency,
              hidden,
            )}
          </strong>
          <small>เงินสดสะสม + มูลค่าหุ้นตามราคาที่มี</small>
          <div className="invest-summary">
            <span>เงินทุนสุทธิ {amount(stats.capital, currency, hidden)}</span>
            <span>{stats.partial ? "รวมเฉพาะส่วนที่คำนวณได้" : "ราคาซื้อขาย / ราคาที่บันทึก"}</span>
          </div>
        </div>
        <div className="metric">
          <span>กำไรที่รับรู้จากซื้อขาย</span>
          <strong className={realized < 0 ? "negative" : ""}>
            {amount(realized, currency, hidden)}
          </strong>
          <small>
            รวมสถานะที่ปิดแล้วและค่าธรรมเนียม{stats.partial ? " · เฉพาะต้นทุนที่ครบ" : ""}
          </small>
        </div>
        <div className="metric metric-highlight">
          <span>{stats.partial ? "กำไรรวมที่คำนวณได้" : "กำไรทั้งหมด"}</span>
          <strong className={stats.profit < 0 ? "negative" : "remaining"}>
            {amount(stats.profit, currency, hidden)}
          </strong>
          <small>รับรู้ + ยังไม่ขาย + ปันผลสุทธิ {amount(stats.dividends, currency, hidden)}</small>
        </div>
        <div className="metric">
          <span>เงินสดจากรายการ ({currency})</span>
          <strong>{amount(stats.cash, currency, hidden)}</strong>
          <small>ยอดตั้งต้น + ฝาก + ขาย + ปันผล − ซื้อ − ถอน − ค่าธรรมเนียม</small>
        </div>
        <div className="metric">
          <span>มูลค่าหุ้นคงเหลือ</span>
          <strong>{amount(stats.securities, currency, hidden)}</strong>
          <small>ต้นทุนคงเหลือ {amount(stats.cost, currency, hidden)}</small>
        </div>
        <div className="metric">
          <span>กำไร / ขาดทุนที่ยังไม่ขาย</span>
          <strong className={stats.unrealized < 0 ? "negative" : ""}>
            {amount(stats.unrealized, currency, hidden)}
          </strong>
          <small>มูลค่าหุ้น − ต้นทุนคงเหลือ</small>
        </div>
      </div>
      <details className="invest-audit">
        <summary>เงินสดเริ่มต้นและการคำนวณมูลค่าพอร์ต</summary>
        <p>
          CSV ไม่ระบุยอดเงินสดก่อนรายการแรก ระบบใช้ 0 จนกว่าคุณจะตั้งค่า ·
          ยอดตั้งต้นเพิ่มมูลค่าพอร์ตและเงินทุนเท่ากัน ไม่เพิ่มกำไร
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
      {!!incomplete.length && (
        <div className="invest-warning">
          <Icon name="help" size={18} />
          <p>
            <strong>
              ตรวจประวัติ {incomplete.map((p) => p.symbol.split(":").at(-1)).join(", ")}
            </strong>
            <br />
            โหมดถือหุ้นอย่างเดียว: บางรอบขายเกินยอดที่มี กำไรจึงรวมเฉพาะรอบที่มีต้นทุนครบ
            ยอดขายสุทธิที่รอตรวจ {amount(stats.unknownCostProceeds, currency, hidden)} · เปลี่ยนเป็น
            Long / Short หากประวัตินี้รวมสถานะขายชอร์ต
          </p>
        </div>
      )}
      {ledger.positionMode !== "long-only" &&
        all.some((p) => p.currency === currency && p.shortEntries.length > 0) && (
          <details className="invest-audit">
            <summary>ตรวจช่วงที่จำนวนหุ้นติดลบ (คำนวณเป็น Short ตามไฟล์)</summary>
            <p>
              ใช้จำนวนหุ้นตามประวัติและต้นทุนเฉลี่ยถ่วงน้ำหนัก สถานะติดลบเป็นหนี้หุ้น
              และซื้อกลับจะรับรู้กำไร / ขาดทุน ไม่เติมรายการซื้อขึ้นเอง
            </p>
            {group
              .filter((p) => p.shortEntries.length)
              .map((p) => (
                <div key={assetKey(p)}>
                  <strong>{p.symbol}</strong>
                  <span>
                    {p.shortEntries.length} ช่วงเปิด Short · กำไรรับรู้{" "}
                    {amount(p.realized, currency, hidden)}
                  </span>
                </div>
              ))}
            <p>
              กำไรรวมจากรายการ {amount(stats.profit, currency, hidden)} · ตรวจกลับด้วยมูลค่าพอร์ต −
              เงินทุนสุทธิ {amount(stats.returnFromFlows, currency, hidden)}
            </p>
          </details>
        )}
      <PortfolioChart ledger={ledger} currency={currency} hidden={hidden} />
      {notice && (
        <div className="invest-notice" role="status">
          {notice}
          <button className="icon-button" aria-label="ปิดข้อความ" onClick={() => setNotice("")}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {removed && (
        <div className="invest-notice">
          <span>
            รายการที่ลบ: {removed.symbol} · {SIDES[removed.side]}
          </span>
          <button
            className="button secondary"
            onClick={() => {
              if (onSave({ ...ledger, entries: [...ledger.entries, removed] })) {
                setRemoved(null);
                setNotice("กู้คืนรายการแล้ว");
              }
            }}
          >
            กู้คืนรายการ
          </button>
        </div>
      )}
      <section className="panel invest-panel">
        <div className="invest-list-head">
          <div className="segmented" aria-label="มุมมองการลงทุน">
            {[
              ["assets", "รายชื่อหุ้น"],
              ["history", "ประวัติทั้งหมด"],
              ["cash", "ฝาก / ถอน"],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={tab === id}
                className={tab === id ? "active" : ""}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className="text-button"
            onClick={() => setAssetEdit({ symbol: "", currency, name: "", note: "" })}
          >
            <Icon name="plus" size={16} />
            เพิ่มหุ้นติดตาม
          </button>
        </div>
        <div className="invest-filters">
          <label className="invest-search">
            <Icon name="search" size={17} />
            <input
              aria-label="ค้นหาหุ้นหรือบันทึก"
              placeholder="ค้นหาชื่อหุ้น หรือบันทึก…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {tab === "assets" && (
            <select
              aria-label="สถานะหุ้น"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">หุ้นทั้งหมด</option>
              <option value="open">ยังถืออยู่</option>
              <option value="closed">ปิดสถานะแล้ว</option>
              <option value="review">รอตรวจประวัติ</option>
            </select>
          )}
          <span className="muted">{tab === "assets" ? visible.length : entries.length} รายการ</span>
        </div>
        {tab === "assets" ? (
          <div className="invest-stock-list">
            {visible.map((p) => (
              <button
                key={assetKey(p)}
                className="invest-stock-row"
                onClick={() => setSelected(assetKey(p))}
              >
                <span className="invest-ticker">{p.symbol.split(":").at(-1)!.slice(0, 4)}</span>
                <span className="invest-stock-name">
                  <strong>{p.name}</strong>
                  <small>
                    {p.symbol} · {p.currency}
                  </small>
                  {p.note && <small className="invest-note-preview">{p.note}</small>}
                </span>
                <span className="invest-stock-qty">
                  <strong>{p.incomplete ? "รอตรวจประวัติ" : num(p.quantity, hidden)}</strong>
                  <small>{p.quantity === 0 ? "ปิดสถานะ / ติดตาม" : "หน่วยคงเหลือ"}</small>
                </span>
                <span className="invest-stock-value">
                  <strong>{amount(p.marketValue, p.currency, hidden)}</strong>
                  <small
                    className={
                      p.unrealized !== undefined && p.unrealized < 0 ? "negative" : "positive"
                    }
                  >
                    {p.unrealized === undefined
                      ? "ยังคำนวณไม่ได้"
                      : `${!hidden && p.unrealized >= 0 ? "+" : ""}${amount(p.unrealized, p.currency, hidden)}`}
                  </small>
                  <small>
                    {p.price !== undefined
                      ? `ราคาเอง ${p.priceDate}`
                      : p.lastTime
                        ? `ราคาในไฟล์ ${p.lastTime}`
                        : "ยังไม่มีราคา"}
                  </small>
                </span>
                <Icon name="right" size={17} />
              </button>
            ))}
          </div>
        ) : (
          <EntryList entries={entries} hidden={hidden} onEdit={setEditing} />
        )}
        {!(tab === "assets" ? visible.length : entries.length) && (
          <div className="empty-state">
            <Icon name="trending" size={32} />
            <h3>{ledger.entries.length ? "ไม่มีรายการตรงกับตัวกรอง" : "เริ่มบันทึกพอร์ตของคุณ"}</h3>
            <p>
              นำเข้า Watchlist CSV หรือเพิ่มรายการซื้อขายด้วยตัวเอง
              <br />
              แต่ละหุ้นมีประวัติและบันทึกแยกกัน
            </p>
            <button className="button secondary" onClick={() => setImporting(true)}>
              นำเข้า CSV
            </button>
          </div>
        )}
      </section>
      <p className="footnote">
        บันทึกในเบราว์เซอร์นี้ · สำรองทั้งหมดรวมโน้ตและราคาที่ตั้งเองได้ในหน้าตั้งค่า (JSON) ·
        เวลาใช้ตามไฟล์ต้นฉบับ
      </p>
      <details className="invest-legacy">
        <summary>
          สินทรัพย์แบบกรอกยอดรวม (บาท) <span>{holdings.length} รายการ · แยกจากสมุดซื้อขาย</span>
        </summary>
        <ManualHoldingsWorkspace holdings={holdings} hidden={hidden} onSave={onSaveHoldings} />
      </details>
      {importing && (
        <ImportDialog
          ledger={ledger}
          hidden={hidden}
          onClose={() => setImporting(false)}
          onImport={(next, c) => {
            if (onSave(next)) {
              setCurrency(c);
              setImporting(false);
              setNotice("นำเข้าข้อมูลการลงทุนแล้ว");
            }
          }}
        />
      )}
      {detail && !editing && !assetEdit && (
        <Modal wide title={`${detail.name} · ${detail.currency}`} onClose={() => setSelected(null)}>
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
                })
              }
            >
              <Icon name="edit" size={15} />
              ราคาและบันทึกหุ้น
            </button>
            <button
              className="button primary"
              onClick={() => newEntry(detail.symbol, "Buy", detail.currency)}
            >
              ซื้อ / ขาย
            </button>
          </div>
          <div className="invest-detail-grid">
            <div>
              <small>จำนวนคงเหลือ</small>
              <strong>
                {num(detail.quantity, hidden)}
                {detail.quantity < 0 ? " (Short)" : ""}
              </strong>
            </div>
            <div>
              <small>ต้นทุนเฉลี่ยต่อหน่วย</small>
              <strong>{amount(detail.average, detail.currency, hidden)}</strong>
            </div>
            <div>
              <small>กำไร / ขาดทุนที่ขายแล้ว</small>
              <strong>{amount(detail.realized, detail.currency, hidden)}</strong>
            </div>
            <div>
              <small>ปันผลสุทธิ</small>
              <strong>{amount(detail.dividends, detail.currency, hidden)}</strong>
            </div>
          </div>
          {detail.note && <p className="invest-detail-note">{detail.note}</p>}
          <div className="panel-heading">
            <h3>ประวัติ {detail.entries.length} รายการ</h3>
            <button
              className="text-button"
              disabled={!detail.entries.length}
              onClick={() =>
                exportEntries(detail.entries, `moneta-${detail.symbol.replace(/[^\w-]/g, "-")}`)
              }
            >
              <Icon name="download" size={15} />
              CSV หุ้นนี้
            </button>
          </div>
          <EntryList entries={[...detail.entries].reverse()} hidden={hidden} onEdit={setEditing} />
          {!detail.entries.length && <p className="muted">ยังไม่มีการซื้อขาย</p>}
        </Modal>
      )}
      {editing && (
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
      )}
      {assetEdit && (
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
            !ledger.entries.some((e) => assetKey(e) === assetKey(assetEdit)) && !!assetEdit.symbol
          }
        />
      )}
    </div>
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
          setMessage("กรอกจำนวนเงินให้ถูกต้อง");
          return;
        }
        if (onSave(parsed)) setMessage("บันทึกเงินสดเริ่มต้นแล้ว");
      }}
    >
      <label>
        เงินสดก่อนรายการแรก ({currency})
        <input inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} />
      </label>
      <button className="button secondary">บันทึกยอดตั้งต้น</button>
      {message && <p role="status">{message}</p>}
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
        {entries.slice(0, limit).map((e) => (
          <button className="invest-entry" key={e.id} onClick={() => onEdit(e)}>
            <span className={`invest-side side-${e.side.toLowerCase()}`}>{SIDES[e.side]}</span>
            <span className="invest-entry-name">
              <strong>{e.symbol}</strong>
              <small>{e.time.replace("T", " ")}</small>
              {e.note && <small className="invest-note-preview">{e.note}</small>}
            </span>
            <span className="invest-entry-number">
              <strong>
                {e.side === "Buy" || e.side === "Sell" || e.side === "Opening"
                  ? num(e.quantity, hidden) + " × " + amount(e.price, e.currency, hidden)
                  : amount(e.quantity, e.currency, hidden)}
              </strong>
              <small>
                {e.side === "Buy" || e.side === "Sell" || e.side === "Opening"
                  ? `ค่าธรรมเนียม ${amount(e.commission, e.currency, hidden)}`
                  : e.currency}
              </small>
            </span>
            <Icon name="edit" size={16} />
          </button>
        ))}
      </div>
      {entries.length > limit && (
        <button className="button secondary invest-more" onClick={() => setLimit(limit + 30)}>
          ดูเพิ่ม ({entries.length - limit})
        </button>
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
        fatal: e instanceof Error ? e.message : "อ่านไฟล์ไม่ได้",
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
      if (file.size > 5 * 1024 * 1024) throw new Error("ไฟล์ต้องไม่เกิน 5 MB");
      setFileName(file.name);
      setText(await file.text());
    } catch (e) {
      setError(e instanceof Error ? e.message : "อ่านไฟล์ไม่ได้");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }
  return (
    <Modal wide title="นำเข้าประวัติการลงทุน" onClose={onClose}>
      <div className="invest-upload">
        <Icon name="upload" size={28} />
        <h3>Watchlist CSV → สมุดลงทุน</h3>
        <p>
          รองรับซื้อ ขาย ปันผล ฝาก และถอน
          <br />
          ตรวจสอบก่อนเพิ่ม ข้อมูลเดิมยังอยู่ครบ
        </p>
        <button className="button primary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "กำลังอ่านไฟล์…" : fileName ? "เลือกไฟล์อื่น" : "เลือกไฟล์ CSV"}
        </button>
        <input
          className="sr-only"
          aria-label="ไฟล์ประวัติลงทุน CSV"
          ref={input}
          type="file"
          accept=".csv,text/csv"
          onChange={read}
        />
        <small>{fileName}</small>
      </div>
      <label className="invest-import-currency">
        สกุลเงินเมื่อไฟล์ไม่ได้ระบุ{" "}
        <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option>USD</option>
          <option>THB</option>
          <option>EUR</option>
          <option>HKD</option>
          <option>JPY</option>
        </select>
      </label>
      {!!preview?.assumedCurrency && (
        <p className="invest-warning">
          ไฟล์ไม่ระบุสกุลเงิน {preview.assumedCurrency} แถว ใช้ {currency} ตามที่เลือก
          กรุณาตรวจให้ตรงกับบัญชี
        </p>
      )}
      {(error || preview?.fatal) && (
        <p className="error-message" role="alert">
          {error || preview?.fatal}
        </p>
      )}
      {!!preview?.errors.length && (
        <div className="error-message" role="alert">
          <strong>ยังนำเข้าไม่ได้ มี {preview.errors.length} แถวที่ต้องแก้</strong>
          {preview.errors.slice(0, 8).map((e) => (
            <p key={e}>{e}</p>
          ))}
        </div>
      )}
      {preview && !preview.fatal && (
        <>
          <div className="invest-preview-counts">
            <strong>{preview.entries.length} รายการถูกต้อง</strong>
            <span>{grouped.length} สินทรัพย์</span>
            <span>{preview.entries.filter((e) => e.symbol === "$CASH").length} ฝาก / ถอน</span>
            <span>{merged.duplicates} รายการซ้ำที่ข้าม</span>
          </div>
          <p className="muted">แยกตามหุ้น · ปันผลเป็นจำนวนเงิน ไม่เพิ่มจำนวนหุ้น</p>
          <div className="invest-preview-list">
            {grouped.map((p) => (
              <div key={assetKey(p)}>
                <strong>{p.symbol}</strong>
                <span>{p.entries.length} รายการ</span>
                <span>{p.incomplete ? "รอตรวจประวัติ" : `${num(p.quantity, hidden)} หน่วย`}</span>
                <small>{p.currency}</small>
              </div>
            ))}
          </div>
          <p className="footnote">
            ค่าธรรมเนียมรวมในต้นทุน · หากขายเกินยอดซื้อ ระบบเก็บประวัติและเว้นกำไรไว้ให้ตรวจสอบ
          </p>
        </>
      )}
      <div className="modal-actions">
        <button className="button secondary" onClick={onClose}>
          ยกเลิก
        </button>
        <button
          className="button primary"
          disabled={
            !preview || !!preview.fatal || !!preview.errors.length || !merged.added.length || busy
          }
          onClick={() => onImport(next, currency)}
        >
          นำเข้า {merged.added.length} รายการ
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
      setError("ตรวจชื่อหุ้น วันที่ สกุลเงิน และตัวเลขให้ถูกต้อง");
      return;
    }
    if (!onSave(next)) setError("ยังบันทึกไม่ได้ ตรวจยอดหุ้นก่อนขายหรือข้อความพื้นที่จัดเก็บ");
  }
  return (
    <Modal title={existing ? "แก้ไขรายการลงทุน" : "บันทึกรายการลงทุน"} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <label>
          ประเภท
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
            {Object.entries(SIDES).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          สกุลเงิน
          <input
            required
            maxLength={3}
            pattern="[A-Za-z]{3}"
            value={draft.currency}
            onChange={(e) => setDraft({ ...draft, currency: e.target.value.toUpperCase() })}
          />
        </label>
        <label className="full">
          ชื่อหุ้นพร้อมตลาด เช่น NASDAQ:NVDA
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
          วันที่และเวลาตามบันทึก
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
          {trade ? "จำนวนหุ้น / หน่วย" : "จำนวนเงิน"}
          <input
            required
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        {trade && (
          <label>
            ราคาต่อหน่วย ({draft.currency})
            <input
              required
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
        )}
        <label>
          ค่าธรรมเนียม ({draft.currency})
          <input
            required
            inputMode="decimal"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </label>
        <label className="full">
          บันทึกของรายการ
          <textarea
            rows={3}
            maxLength={4000}
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          />
        </label>
        {error && (
          <p className="error-message full" role="alert">
            {error}
          </p>
        )}
        {existing && (
          <div className="full">
            {deleting ? (
              <div className="invest-warning">
                <span>ยืนยันลบรายการนี้?</span>
                <button type="button" className="button secondary" onClick={() => onDelete(entry)}>
                  ยืนยันลบ
                </button>
                <button type="button" className="text-button" onClick={() => setDeleting(false)}>
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="text-button negative"
                onClick={() => setDeleting(true)}
              >
                ลบรายการ
              </button>
            )}
          </div>
        )}
        <p className="footnote full">
          {draft.side === "Opening"
            ? "หุ้นยกมาลงวันที่ก่อนรายการซื้อขายแรก ใช้ราคาต้นทุนต่อหน่วย และไม่หักเงินสดซ้ำ"
            : "เป็นสมุดบันทึก ไม่มีการส่งคำสั่งซื้อขายจริง"}
        </p>
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="button primary">บันทึกรายการ</button>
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
      setError("ตรวจชื่อหุ้น สกุลเงิน ราคา และวันที่ให้ถูกต้อง");
      return;
    }
    onSave(next);
  }
  return (
    <Modal title="ราคาและบันทึกหุ้น" onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <label>
          ชื่อหุ้นพร้อมตลาด
          <input
            autoFocus
            required
            disabled={locked}
            value={draft.symbol}
            onChange={(e) => setDraft({ ...draft, symbol: e.target.value.toUpperCase() })}
          />
        </label>
        <label>
          สกุลเงิน
          <input
            required
            disabled={locked}
            maxLength={3}
            value={draft.currency}
            onChange={(e) => setDraft({ ...draft, currency: e.target.value.toUpperCase() })}
          />
        </label>
        <label className="full">
          ชื่อที่แสดง
          <input
            maxLength={150}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          ราคาต่อหน่วยที่กรอกเอง
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label>
          วันที่ของราคา
          <input
            type="date"
            required={!!price.trim()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <p className="footnote full">เว้นราคาเพื่อกลับไปใช้ราคาซื้อขายล่าสุดในไฟล์</p>
        <label className="full">
          บันทึกของหุ้นนี้
          <textarea
            rows={4}
            maxLength={4000}
            placeholder="แผนการลงทุน เหตุผลที่ซื้อ หรือสิ่งที่ต้องติดตาม"
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
          />
        </label>
        {error && (
          <p className="error-message full" role="alert">
            {error}
          </p>
        )}
        {canRemove && (
          <button type="button" className="text-button negative full" onClick={onRemove}>
            นำออกจากหุ้นติดตาม
          </button>
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="button primary">บันทึกข้อมูลหุ้น</button>
        </div>
      </form>
    </Modal>
  );
}

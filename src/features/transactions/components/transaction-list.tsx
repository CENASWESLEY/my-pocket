"use client";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { CATEGORIES, getCategory, KIND_LABELS } from "@/features/finance/config";
import type { Transaction } from "@/features/finance/types";
import { money, shortDate, monthLabel } from "@/lib/format";
import { cashDelta } from "@/features/finance/services/calculations";

/** Search and filter transactions without mutating their underlying source records. */
export function TransactionList({
  transactions,
  hidden,
  onEdit,
  compact = false,
  onViewAll,
  groupByMonth = false,
  initialView = "calendar",
  viewPreferenceKey = "moneta.transaction-view.v1",
  statement = false,
}: {
  transactions: Transaction[];
  hidden: boolean;
  onEdit: (transaction: Transaction) => void;
  compact?: boolean;
  onViewAll?: () => void;
  groupByMonth?: boolean;
  initialView?: "calendar" | "row";
  viewPreferenceKey?: string;
  statement?: boolean;
}) {
  const [view, setView] = useState<"calendar" | "row">(initialView);
  const [viewReady, setViewReady] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(viewPreferenceKey);
      if (saved === "calendar" || saved === "row") setView(saved);
    } catch {
      /* Layout works without storage. */
    }
    setViewReady(true);
  }, [viewPreferenceKey]);
  useEffect(() => {
    if (!viewReady) return;
    try {
      localStorage.setItem(viewPreferenceKey, view);
    } catch {
      /* Optional preference. */
    }
  }, [view, viewReady, viewPreferenceKey]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [review, setReview] = useState(false);
  const [direction, setDirection] = useState("all");
  const items = useMemo(
    () =>
      transactions
        .filter(
          (item) =>
            `${item.description} ${item.note}`.toLowerCase().includes(query.toLowerCase()) &&
            (category === "all" || item.categoryId === category) &&
            (direction === "all" ||
              (direction === "in"
                ? item.direction === "in" || (!item.direction && item.kind === "income")
                : item.direction === "out" || (!item.direction && item.kind !== "income"))) &&
            (!review || !item.reviewed),
        )
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            (b.bank?.time ?? "").localeCompare(a.bank?.time ?? "") ||
            (b.bank?.row ?? 0) - (a.bank?.row ?? 0),
        ),
    [transactions, query, category, review, direction],
  );
  const visible = compact ? items.slice(0, 5) : items;
  const months = new Map<string, Map<string, Transaction[]>>();
  for (const item of visible) {
    const month = item.date.slice(0, 7);
    const days = months.get(month) ?? new Map<string, Transaction[]>();
    const entries = days.get(item.date) ?? [];
    entries.push(item);
    days.set(item.date, entries);
    months.set(month, days);
  }

  function entryCard(item: Transaction) {
    const category = getCategory(item.categoryId);
    const incoming = item.direction === "in" || (!item.direction && item.kind === "income");
    const transfer = item.kind === "transfer";
    return (
      <button
        className="transaction-entry"
        key={item.id}
        onClick={() => onEdit(item)}
        aria-label={`แก้ไข ${item.description}`}
      >
        <span className="transaction-entry-top">
          <span
            className="category-icon"
            style={{ background: `${category.color}1a`, color: category.color }}
          >
            <Icon name={category.icon} size={16} />
          </span>
          <strong className={transfer ? "muted" : incoming ? "positive" : "negative"}>
            {transfer ? "↔ " : incoming ? "+" : "−"}
            {money(item.amount, hidden, true)}
          </strong>
          <Icon name="edit" size={13} />
        </span>
        <strong className="transaction-entry-name">{item.description}</strong>
        <span className="transaction-entry-note">
          {transfer ? "โอนภายใน · ไม่นับเป็นรายจ่าย" : item.note || KIND_LABELS[item.kind]}
        </span>
        <span className="transaction-entry-meta">
          <span>
            {category.label}
            {item.bank?.time ? ` · ${item.bank.time}` : ""}
          </span>
          <span className={`status ${item.reviewed ? "confirmed" : "pending"}`}>
            {item.reviewed ? "ตรวจแล้ว" : "รอตรวจ"}
          </span>
        </span>
      </button>
    );
  }
  return (
    <section className={`panel transactions-panel ${compact ? "compact" : ""}`}>
      <div className="panel-heading">
        <div>
          <h2>{compact ? "รายการล่าสุด" : "รายการทั้งหมด"}</h2>
          {!compact && <p>{items.length} รายการในช่วงที่เลือก</p>}
        </div>
        {compact ? (
          <button className="text-button" onClick={onViewAll}>
            ดูรายการทั้งหมด <Icon name="right" size={16} />
          </button>
        ) : (
          <span className="subtle-badge">แก้ไขได้ทุกรายการ</span>
        )}
      </div>
      {!compact && (
        <div className="transaction-view-switch segmented" aria-label="รูปแบบรายการ">
          <button
            className={view === "calendar" ? "active" : ""}
            aria-pressed={view === "calendar"}
            onClick={() => setView("calendar")}
          >
            <Icon name="layers" size={16} /> Calendar
          </button>
          <button
            className={view === "row" ? "active" : ""}
            aria-pressed={view === "row"}
            onClick={() => setView("row")}
          >
            <Icon name="list" size={16} /> รายการแบบแถว
          </button>
        </div>
      )}
      {!compact && (
        <div className="filter-toolbar">
          <label className="search-field">
            <Icon name="search" size={18} />
            <input
              aria-label="ค้นหารายการ"
              placeholder="ค้นหารายการ หรือโน้ต…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select
            aria-label="กรองหมวดหมู่"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="all">ทุกหมวดหมู่</option>
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <button
            className={`button secondary ${review ? "selected" : ""}`}
            aria-pressed={review}
            onClick={() => setReview(!review)}
          >
            รอตรวจทาน
          </button>
          <select
            aria-label="กรองเงินเข้าออก"
            value={direction}
            onChange={(event) => setDirection(event.target.value)}
          >
            <option value="all">เงินเข้าและออก</option>
            <option value="in">เงินเข้า</option>
            <option value="out">เงินออก</option>
          </select>
        </div>
      )}
      {view === "calendar" ? (
        <div className="transaction-calendar" aria-label="รายการแบบการ์ดรายวัน">
          {[...months].map(([month, days]) => {
            const records = [...days.values()].flat();
            const incoming = records.reduce((sum, item) => sum + Math.max(0, cashDelta(item)), 0);
            const outgoing = records.reduce((sum, item) => sum - Math.min(0, cashDelta(item)), 0);
            return (
              <section className="transaction-calendar-month" key={month}>
                {(!compact || groupByMonth) && (
                  <header className="transaction-month-summary">
                    <h3>{monthLabel(month)}</h3>
                    <span>{records.length} รายการ</span>
                    <span className="positive">เข้า {money(incoming, hidden, true)}</span>
                    <span className="negative">ออก {money(outgoing, hidden, true)}</span>
                  </header>
                )}
                <div className="transaction-day-grid">
                  {[...days].map(([date, entries]) => (
                    <article className="transaction-day" key={date}>
                      <header className="transaction-day-heading">
                        <time dateTime={date}>
                          <strong>{Number(date.slice(-2))}</strong>
                          <span>
                            {new Intl.DateTimeFormat("th-TH", {
                              weekday: "long",
                              timeZone: "Asia/Bangkok",
                            }).format(new Date(`${date}T12:00:00+07:00`))}
                          </span>
                        </time>
                        <span>
                          {shortDate(date)} · {entries.length} รายการ
                        </span>
                      </header>
                      {entries.slice(0, 3).map(entryCard)}
                      {entries.length > 3 && (
                        <details className="transaction-day-more">
                          <summary>ดูอีก {entries.length - 3} รายการของวันนี้</summary>
                          {entries.slice(3).map(entryCard)}
                        </details>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="transaction-rows table-wrap">
          <table>
            <thead>
              <tr>
                <th>เวลา</th>
                <th>รายการ / หมวดหมู่</th>
                <th>ประเภท</th>
                <th className="align-right">จำนวนเงิน</th>
                {statement && <th className="align-right">คงเหลือตามต้นฉบับ</th>}
                <th>สถานะ</th>
              </tr>
            </thead>
            {[...months].map(([month, days]) => (
              <tbody key={month}>
                {[...days].map(([date, entries]) => (
                  <TransactionDayRows
                    key={date}
                    date={date}
                    entries={entries}
                    hidden={hidden}
                    statement={statement}
                    onEdit={onEdit}
                  />
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      {!visible.length && (
        <div className="empty-state">
          <Icon name="search" size={30} />
          <h3>ยังไม่มีรายการที่ตรงกัน</h3>
          <p>ลองเปลี่ยนช่วงเวลา ตัวกรอง หรือนำเข้าข้อมูลของคุณ</p>
        </div>
      )}
      {!compact && !!visible.length && (
        <div className="table-footnote">
          <Icon name="shield" size={15} /> ค่าที่แก้ไขเก็บแยกจากข้อมูลต้นฉบับของไฟล์
        </div>
      )}
    </section>
  );
}

function TransactionDayRows({
  date,
  entries,
  hidden,
  statement,
  onEdit,
}: {
  date: string;
  entries: Transaction[];
  hidden: boolean;
  statement: boolean;
  onEdit: (t: Transaction) => void;
}) {
  return (
    <>
      <tr className="transaction-date-group">
        <th colSpan={statement ? 6 : 5}>
          <time dateTime={date}>
            {shortDate(date)} {Number(date.slice(0, 4)) + 543}
          </time>
          <span>{entries.length} รายการ</span>
        </th>
      </tr>
      {entries.map((item) => {
        const transfer = item.kind === "transfer";
        const incoming = cashDelta(item) > 0;
        return (
          <tr key={item.id}>
            <td>{item.bank?.time || "—"}</td>
            <td>
              <button
                className="row-edit"
                onClick={() => onEdit(item)}
                aria-label={`แก้ไข ${item.description}`}
              >
                <strong>{item.description}</strong>
                <small>
                  {getCategory(item.categoryId).label}
                  {item.note ? ` · ${item.note}` : ""}
                </small>
                {statement && (
                  <small>
                    {item.bank ? `${item.bank.fileName} · หน้า ${item.bank.page}` : "บันทึกในระบบ"}
                  </small>
                )}
              </button>
            </td>
            <td>
              <span className={transfer ? "internal-transfer-label" : ""}>
                {transfer ? "โอนภายใน" : incoming ? "เงินเข้า" : "เงินออก"}
              </span>
              {transfer && <small className="row-transfer-note">ไม่นับรายจ่าย</small>}
            </td>
            <td
              className={`align-right row-money ${transfer ? "muted" : incoming ? "positive" : "negative"}`}
            >
              {transfer && !item.direction && !item.bank ? "↔ " : incoming ? "+" : "−"}
              {money(item.amount, hidden, true)}
            </td>
            {statement && (
              <td className="align-right row-money">
                {item.bank ? money(item.bank.balance, hidden, true) : "—"}
              </td>
            )}
            <td>
              <span className={`status ${item.reviewed ? "confirmed" : "pending"}`}>
                {item.reviewed ? "ตรวจแล้ว" : "รอตรวจ"}
              </span>
            </td>
          </tr>
        );
      })}
    </>
  );
}

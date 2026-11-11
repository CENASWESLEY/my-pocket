"use client";
import { useMemo, useState } from "react";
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
}: {
  transactions: Transaction[];
  hidden: boolean;
  onEdit: (transaction: Transaction) => void;
  compact?: boolean;
  onViewAll?: () => void;
  groupByMonth?: boolean;
}) {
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
    const transfer = !item.bank && item.kind === "transfer";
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
          <strong className={incoming ? "positive" : transfer ? "muted" : "negative"}>
            {incoming ? "+" : transfer ? "↔ " : "−"}
            {money(item.amount, hidden, true)}
          </strong>
          <Icon name="edit" size={13} />
        </span>
        <strong className="transaction-entry-name">{item.description}</strong>
        <span className="transaction-entry-note">{item.note || KIND_LABELS[item.kind]}</span>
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

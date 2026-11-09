"use client";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { CATEGORIES, getCategory, KIND_LABELS } from "@/features/finance/config";
import type { Transaction } from "@/features/finance/types";
import { money, shortDate } from "@/lib/format";

/** Search and filter transactions without mutating their underlying source records. */
export function TransactionList({
  transactions,
  hidden,
  onEdit,
  compact = false,
  onViewAll,
}: {
  transactions: Transaction[];
  hidden: boolean;
  onEdit: (transaction: Transaction) => void;
  compact?: boolean;
  onViewAll?: () => void;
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
      <div className="table-wrap">
        <table className="transaction-table">
          <thead>
            <tr>
              <th>วันที่</th>
              <th>รายละเอียด</th>
              <th>หมวดหมู่</th>
              <th className="align-right">จำนวนเงิน</th>
              <th>สถานะ</th>
              <th>
                <span className="sr-only">แก้ไข</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((item) => {
              const category = getCategory(item.categoryId);
              return (
                <tr key={item.id}>
                  <td className="transaction-date">{shortDate(item.date)}</td>
                  <td>
                    <div className="transaction-description">
                      <span
                        className="category-icon"
                        style={{ background: `${category.color}1a`, color: category.color }}
                      >
                        <Icon name={category.icon} size={17} />
                      </span>
                      <div>
                        <strong>{item.description}</strong>
                        <small>{item.note || KIND_LABELS[item.kind]}</small>
                      </div>
                    </div>
                  </td>
                  <td className="transaction-category">
                    <span className="color-dot" style={{ background: category.color }} />
                    {category.label}
                  </td>
                  <td
                    className={`transaction-amount align-right ${item.direction === "in" || (!item.direction && item.kind === "income") ? "positive" : !item.direction && item.kind === "transfer" ? "muted" : "negative"}`}
                  >
                    {item.direction === "in" || (!item.direction && item.kind === "income")
                      ? "+"
                      : !item.bank && item.kind === "transfer"
                        ? "↔ "
                        : "−"}
                    {money(item.amount, hidden, true)}
                  </td>
                  <td className="transaction-status">
                    <span className={`status ${item.reviewed ? "confirmed" : "pending"}`}>
                      {item.reviewed ? "ตรวจแล้ว" : "รอตรวจ"}
                    </span>
                  </td>
                  <td>
                    <button
                      className="icon-button small"
                      aria-label={`แก้ไข ${item.description}`}
                      onClick={() => onEdit(item)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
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

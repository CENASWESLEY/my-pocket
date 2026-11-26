"use client";
import { tr, getLanguage } from "@/lib/i18n";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { getCategory } from "@/features/finance/config";
import type { Transaction } from "@/features/finance/types";
import { money } from "@/lib/format";
import { cashDelta } from "@/features/finance/services/calculations";
import { DatedStatement } from "./dated-statement";
import { LEDGER_COLUMNS, ledgerRow } from "./ledger-presentation";
import { useCategories } from "@/features/finance/components/category-provider";
import {
  categoryLabel,
  categoryPath,
  isInCategory,
  rootCategory,
} from "@/features/finance/services/categories";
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
  initialDirection = "all",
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
  initialDirection?: "all" | "in" | "out";
}) {
  const categories = useCategories();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [review, setReview] = useState(false);
  const [direction, setDirection] = useState<string>(initialDirection);
  const items = useMemo(
    () =>
      transactions
        .filter(
          (item) =>
            `${item.description} ${item.source === "demo" ? tr(item.description) : ""} ${item.note} ${getCategory(item.categoryId, categories).label} ${categoryPath(getCategory(item.categoryId, categories), categories)}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (category === "all" || isInCategory(item.categoryId, category, categories)) &&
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
    [transactions, query, category, review, direction, categories, getLanguage()],
  );
  const visible = compact ? items.slice(0, 5) : items;
  const columns = [...LEDGER_COLUMNS];
  if (statement)
    columns.splice(4, 0, { key: "balance", label: "คงเหลือตามต้นฉบับ", numeric: true });
  const rows = visible.map((item) => {
    const category = getCategory(item.categoryId, categories);
    const transfer = item.kind === "transfer";
    const incoming = cashDelta(item) > 0;
    const row = ledgerRow({
      id: item.id,
      date: item.date,
      time: item.bank?.time ?? undefined,
      title: item.source === "demo" ? tr(item.description) : item.description,
      subtitle: (
        <>
          {categoryPath(category, categories)}
          {item.note ? " · " + item.note : ""}
        </>
      ),
      detail: statement
        ? item.bank
          ? item.bank.fileName + " · " + tr("หน้า") + " " + item.bank.page
          : tr("บันทึกในระบบ")
        : undefined,
      type: tr(transfer ? "โอนภายใน" : incoming ? "เงินเข้า" : "เงินออก"),
      internal: transfer,
      amount: (
        <>
          {transfer && !item.direction && !item.bank ? "↔ " : incoming ? "+" : "−"}
          {money(item.amount, hidden, true)}
        </>
      ),
      tone: transfer ? "muted" : incoming ? "positive" : "negative",
      category,
      status: tr(item.reviewed ? "ตรวจแล้ว" : "รอตรวจ"),
      confirmed: item.reviewed,
      onSelect: () => onEdit(item),
    });
    if (statement) row.cells.splice(4, 0, item.bank ? money(item.bank.balance, hidden, true) : "—");
    return row;
  });
  return (
    <section className={`panel transactions-panel ${compact ? "compact" : ""}`}>
      <div className="panel-heading">
        <div>
          <h2>{tr(compact ? tr("รายการล่าสุด") : tr("รายการทั้งหมด"))}</h2>
          {tr(
            !compact && (
              <p>
                {tr(items.length)}
                {tr(" รายการในช่วงที่เลือก")}
              </p>
            ),
          )}
        </div>
        {tr(
          compact ? (
            <button className="text-button" onClick={onViewAll}>
              {tr("ดูรายการทั้งหมด ")}
              <Icon name="right" size={16} />
            </button>
          ) : (
            <span className="subtle-badge">{tr("แก้ไขได้ทุกรายการ")}</span>
          ),
        )}
      </div>
      <DatedStatement
        columns={columns}
        rows={rows}
        preferenceKey={viewPreferenceKey}
        initialView={initialView}
        showViewSwitch={!compact}
        showMonthHeadings={!compact || groupByMonth}
        monthSummary={(month) => {
          const entries = visible.filter((t) => t.date.startsWith(month));
          const incoming = entries.reduce((sum, t) => sum + Math.max(0, cashDelta(t)), 0);
          const outgoing = entries.reduce((sum, t) => sum - Math.min(0, cashDelta(t)), 0);
          return (
            <>
              <span className="positive">
                {tr("เข้า ")}
                {money(incoming, hidden, true)}
              </span>
              <span className="negative">
                {tr("ออก ")}
                {money(outgoing, hidden, true)}
              </span>
            </>
          );
        }}
        toolbar={
          <>
            {tr(
              !compact && (
                <div className="filter-toolbar">
                  <label className="search-field">
                    <Icon name="search" size={18} />
                    <input
                      aria-label={tr("ค้นหารายการ")}
                      placeholder={tr("ค้นหารายการ หรือโน้ต\u2026")}
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                  <select
                    aria-label={tr("กรองหมวดหมู่")}
                    value={category === "all" ? "all" : rootCategory(category, categories).id}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    <option value="all">{tr("ทุกหมวดหมู่")}</option>
                    {tr(
                      categories
                        .filter((item) => !item.parentId)
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {categoryLabel(item)}
                          </option>
                        )),
                    )}
                  </select>
                  {category !== "all" &&
                    categories.some(
                      (c) => c.parentId === rootCategory(category, categories).id,
                    ) && (
                      <select
                        aria-label={tr("กรองหมวดย่อย")}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        <option value={rootCategory(category, categories).id}>
                          {tr("ทุกหมวดย่อย")}
                        </option>
                        {categories
                          .filter((c) => c.parentId === rootCategory(category, categories).id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {categoryLabel(c)}
                            </option>
                          ))}
                      </select>
                    )}
                  <button
                    className={`button secondary ${review ? "selected" : ""}`}
                    aria-pressed={review}
                    onClick={() => setReview(!review)}
                  >
                    {tr("รอตรวจทาน")}
                  </button>
                  <select
                    aria-label={tr("กรองเงินเข้าออก")}
                    value={direction}
                    onChange={(event) => setDirection(event.target.value)}
                  >
                    <option value="all">{tr("เงินเข้าและออก")}</option>
                    <option value="in">{tr("เงินเข้า")}</option>
                    <option value="out">{tr("เงินออก")}</option>
                  </select>
                </div>
              ),
            )}
          </>
        }
      />
      {tr(
        !compact && !!visible.length && (
          <div className="table-footnote">
            <Icon name="shield" size={15} />
            {tr(" ค่าที่แก้ไขเก็บแยกจากข้อมูลต้นฉบับของไฟล์")}
          </div>
        ),
      )}
    </section>
  );
}

"use client";
import { tr, uiLocale, yearOffset, getLanguage } from "@/lib/i18n";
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
  const [direction, setDirection] = useState<string>(initialDirection);
  const items = useMemo(
    () =>
      transactions
        .filter(
          (item) =>
            `${item.description} ${item.source === "demo" ? tr(item.description) : ""} ${item.note} ${getCategory(item.categoryId).label} ${tr(getCategory(item.categoryId).label)}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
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
    [transactions, query, category, review, direction, getLanguage()],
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
        aria-label={tr(`แก้ไข ${item.description}`)}
      >
        <span className="transaction-entry-top">
          <span
            className="category-icon"
            style={{ background: `${category.color}1a`, color: category.color }}
          >
            <Icon name={category.icon} size={16} />
          </span>
          <strong className={transfer ? "muted" : incoming ? "positive" : "negative"}>
            {tr(transfer ? "↔ " : incoming ? "+" : "−")}
            {tr(money(item.amount, hidden, true))}
          </strong>
          <Icon name="edit" size={13} />
        </span>
        <strong className="transaction-entry-name">
          {item.source === "demo" ? tr(item.description) : item.description}
        </strong>
        <span className="transaction-entry-note">
          {tr(
            transfer
              ? tr("โอนภายใน \u00B7 ไม่นับเป็นรายจ่าย")
              : item.note || KIND_LABELS[item.kind],
          )}
        </span>
        <span className="transaction-entry-meta">
          <span>
            {tr(category.label)}
            {tr(item.bank?.time ? ` · ${item.bank.time}` : "")}
          </span>
          <span className={`status ${item.reviewed ? "confirmed" : "pending"}`}>
            {tr(item.reviewed ? tr("ตรวจแล้ว") : tr("รอตรวจ"))}
          </span>
        </span>
      </button>
    );
  }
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
      {tr(
        !compact && (
          <div className="transaction-view-switch segmented" aria-label={tr("รูปแบบรายการ")}>
            <button
              className={view === "calendar" ? "active" : ""}
              aria-pressed={view === "calendar"}
              onClick={() => setView("calendar")}
            >
              <Icon name="layers" size={16} />
              {tr(" Calendar")}
            </button>
            <button
              className={view === "row" ? "active" : ""}
              aria-pressed={view === "row"}
              onClick={() => setView("row")}
            >
              <Icon name="list" size={16} />
              {tr(" รายการแบบแถว")}
            </button>
          </div>
        ),
      )}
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
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">{tr("ทุกหมวดหมู่")}</option>
              {tr(
                CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {tr(item.label)}
                  </option>
                )),
              )}
            </select>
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
      {tr(
        view === "calendar" ? (
          <div className="transaction-calendar" aria-label={tr("รายการแบบการ์ดรายวัน")}>
            {tr(
              [...months].map(([month, days]) => {
                const records = [...days.values()].flat();
                const incoming = records.reduce(
                  (sum, item) => sum + Math.max(0, cashDelta(item)),
                  0,
                );
                const outgoing = records.reduce(
                  (sum, item) => sum - Math.min(0, cashDelta(item)),
                  0,
                );
                return (
                  <section className="transaction-calendar-month" key={month}>
                    {tr(
                      (!compact || groupByMonth) && (
                        <header className="transaction-month-summary">
                          <h3>{tr(monthLabel(month))}</h3>
                          <span>
                            {tr(records.length)}
                            {tr(" รายการ")}
                          </span>
                          <span className="positive">
                            {tr("เข้า ")}
                            {tr(money(incoming, hidden, true))}
                          </span>
                          <span className="negative">
                            {tr("ออก ")}
                            {tr(money(outgoing, hidden, true))}
                          </span>
                        </header>
                      ),
                    )}
                    <div className="transaction-day-grid">
                      {tr(
                        [...days].map(([date, entries]) => (
                          <article className="transaction-day" key={date}>
                            <header className="transaction-day-heading">
                              <time dateTime={date}>
                                <strong>{tr(Number(date.slice(-2)))}</strong>
                                <span>
                                  {tr(
                                    new Intl.DateTimeFormat(uiLocale(), {
                                      weekday: "long",
                                      timeZone: "Asia/Bangkok",
                                    }).format(new Date(`${date}T12:00:00+07:00`)),
                                  )}
                                </span>
                              </time>
                              <span>
                                {tr(shortDate(date))}
                                {tr(" \u00B7 ")}
                                {tr(entries.length)}
                                {tr(" รายการ")}
                              </span>
                            </header>
                            {tr(entries.slice(0, 3).map(entryCard))}
                            {tr(
                              entries.length > 3 && (
                                <details className="transaction-day-more">
                                  <summary>
                                    {tr("ดูอีก ")}
                                    {tr(entries.length - 3)}
                                    {tr(" รายการของวันนี้")}
                                  </summary>
                                  {tr(entries.slice(3).map(entryCard))}
                                </details>
                              ),
                            )}
                          </article>
                        )),
                      )}
                    </div>
                  </section>
                );
              }),
            )}
          </div>
        ) : (
          <div className="transaction-rows table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{tr("เวลา")}</th>
                  <th>{tr("รายการ / หมวดหมู่")}</th>
                  <th>{tr("ประเภท")}</th>
                  <th className="align-right">{tr("จำนวนเงิน")}</th>
                  {tr(statement && <th className="align-right">{tr("คงเหลือตามต้นฉบับ")}</th>)}
                  <th>{tr("สถานะ")}</th>
                </tr>
              </thead>
              {tr(
                [...months].map(([month, days]) => (
                  <tbody key={month}>
                    {tr(
                      [...days].map(([date, entries]) => (
                        <TransactionDayRows
                          key={date}
                          date={date}
                          entries={entries}
                          hidden={hidden}
                          statement={statement}
                          onEdit={onEdit}
                        />
                      )),
                    )}
                  </tbody>
                )),
              )}
            </table>
          </div>
        ),
      )}
      {tr(
        !visible.length && (
          <div className="empty-state">
            <Icon name="search" size={30} />
            <h3>{tr("ยังไม่มีรายการที่ตรงกัน")}</h3>
            <p>{tr("ลองเปลี่ยนช่วงเวลา ตัวกรอง หรือนำเข้าข้อมูลของคุณ")}</p>
          </div>
        ),
      )}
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
            {tr(shortDate(date))} {tr(Number(date.slice(0, 4)) + yearOffset())}
          </time>
          <span>
            {tr(entries.length)}
            {tr(" รายการ")}
          </span>
        </th>
      </tr>
      {tr(
        entries.map((item) => {
          const transfer = item.kind === "transfer";
          const incoming = cashDelta(item) > 0;
          return (
            <tr key={item.id}>
              <td>{tr(item.bank?.time || "—")}</td>
              <td>
                <button
                  className="row-edit"
                  onClick={() => onEdit(item)}
                  aria-label={tr(`แก้ไข ${item.description}`)}
                >
                  <strong>
                    {item.source === "demo" ? tr(item.description) : item.description}
                  </strong>
                  <small>
                    {tr(getCategory(item.categoryId).label)}
                    {tr(item.note ? ` · ${item.note}` : "")}
                  </small>
                  {tr(
                    statement && (
                      <small>
                        {tr(
                          item.bank
                            ? tr(`${item.bank.fileName} · หน้า ${item.bank.page}`)
                            : tr("บันทึกในระบบ"),
                        )}
                      </small>
                    ),
                  )}
                </button>
              </td>
              <td>
                <span className={transfer ? "internal-transfer-label" : ""}>
                  {tr(transfer ? tr("โอนภายใน") : incoming ? tr("เงินเข้า") : tr("เงินออก"))}
                </span>
                {tr(transfer && <small className="row-transfer-note">{tr("ไม่นับรายจ่าย")}</small>)}
              </td>
              <td
                className={`align-right row-money ${transfer ? "muted" : incoming ? "positive" : "negative"}`}
              >
                {tr(transfer && !item.direction && !item.bank ? "↔ " : incoming ? "+" : "−")}
                {tr(money(item.amount, hidden, true))}
              </td>
              {tr(
                statement && (
                  <td className="align-right row-money">
                    {tr(item.bank ? money(item.bank.balance, hidden, true) : "—")}
                  </td>
                ),
              )}
              <td>
                <span className={`status ${item.reviewed ? "confirmed" : "pending"}`}>
                  {tr(item.reviewed ? tr("ตรวจแล้ว") : tr("รอตรวจ"))}
                </span>
              </td>
            </tr>
          );
        }),
      )}
    </>
  );
}

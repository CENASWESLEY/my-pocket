"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { monthLabel, shortDate } from "@/lib/format";
import { tr, uiLocale, yearOffset } from "@/lib/i18n";

export interface StatementColumn {
  key: string;
  label: string;
  numeric?: boolean;
  primary?: boolean;
}
export interface StatementRow {
  id: string;
  date: string;
  time?: string;
  title: string;
  cells: ReactNode[];
  onSelect?: () => void;
  card?: ReactNode;
}

/** Shared day/month layout for account movements and native-currency stock statements. */
export function DatedStatement({
  columns,
  rows,
  preferenceKey,
  initialView = "row",
  showViewSwitch = true,
  showMonthHeadings = true,
  toolbar,
  monthSummary,
}: {
  columns: StatementColumn[];
  rows: StatementRow[];
  preferenceKey: string;
  initialView?: "calendar" | "row";
  showViewSwitch?: boolean;
  showMonthHeadings?: boolean;
  toolbar?: ReactNode;
  monthSummary?: (month: string) => ReactNode;
}) {
  const [view, setView] = useState<"calendar" | "row">(initialView);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (saved === "calendar" || saved === "row") setView(saved);
    } catch {
      /* Optional layout preference. */
    }
    setReady(true);
  }, [preferenceKey]);
  function changeView(next: "calendar" | "row") {
    setView(next);
    try {
      localStorage.setItem(preferenceKey, next);
    } catch {
      /* Optional preference. */
    }
  }
  const months = new Map<string, Map<string, StatementRow[]>>();
  for (const row of [...rows].sort(
    (a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""),
  )) {
    const month = row.date.slice(0, 7);
    const days = months.get(month) ?? new Map<string, StatementRow[]>();
    days.set(row.date, [...(days.get(row.date) ?? []), row]);
    months.set(month, days);
  }
  const dateLabel = (date: string) =>
    `${shortDate(date)} ${Number(date.slice(0, 4)) + yearOffset()}`;
  function card(row: StatementRow) {
    const content = row.card ?? (
      <>
        <strong className="transaction-entry-name">{row.cells[0]}</strong>
        {row.time && <small className="muted">{row.time}</small>}
        <dl className="statement-card-fields">
          {columns.slice(1).map((column, index) => (
            <div key={column.key}>
              <dt>{tr(column.label)}</dt>
              <dd>{row.cells[index + 1]}</dd>
            </div>
          ))}
        </dl>
      </>
    );
    return row.onSelect ? (
      <button
        key={row.id}
        className="transaction-entry"
        onClick={row.onSelect}
        aria-label={tr("แก้ไข") + " " + row.title}
      >
        {content}
      </button>
    ) : (
      <div key={row.id} className="transaction-entry">
        {content}
      </div>
    );
  }
  return (
    <div className="dated-statement">
      {showViewSwitch && (
        <div className="transaction-view-switch segmented" aria-label={tr("รูปแบบรายการ")}>
          <button
            disabled={!ready}
            className={view === "calendar" ? "active" : ""}
            aria-pressed={view === "calendar"}
            onClick={() => changeView("calendar")}
          >
            <Icon name="layers" size={16} />
            {tr(" Calendar")}
          </button>
          <button
            disabled={!ready}
            className={view === "row" ? "active" : ""}
            aria-pressed={view === "row"}
            onClick={() => changeView("row")}
          >
            <Icon name="list" size={16} />
            {tr(" รายการแบบแถว")}
          </button>
        </div>
      )}
      {toolbar}
      {view === "calendar" ? (
        <div className="transaction-calendar" aria-label={tr("รายการแบบการ์ดรายวัน")}>
          {[...months].map(([month, days]) => (
            <section className="transaction-calendar-month" key={month}>
              {showMonthHeadings && (
                <header className="transaction-month-summary">
                  <h3>{monthLabel(month)}</h3>
                  <span>
                    {[...days.values()].reduce((s, d) => s + d.length, 0)} {tr("รายการ")}
                  </span>
                  {monthSummary?.(month)}
                </header>
              )}
              <div className="transaction-day-grid">
                {[...days].map(([date, entries]) => (
                  <article key={date} className="transaction-day">
                    <header className="transaction-day-heading">
                      <time dateTime={date}>
                        <strong>{Number(date.slice(-2))}</strong>
                        <span>
                          {new Intl.DateTimeFormat(uiLocale(), {
                            weekday: "long",
                            timeZone: "Asia/Bangkok",
                          }).format(new Date(`${date}T12:00:00+07:00`))}
                        </span>
                      </time>
                      <span>
                        {dateLabel(date)} · {entries.length} {tr("รายการ")}
                      </span>
                    </header>
                    {entries.slice(0, 3).map(card)}
                    {entries.length > 3 && (
                      <details className="transaction-day-more">
                        <summary>
                          {tr("ดูอีก ")}
                          {entries.length - 3}
                          {tr(" รายการของวันนี้")}
                        </summary>
                        {entries.slice(3).map(card)}
                      </details>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="transaction-rows table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    scope="col"
                    key={column.key}
                    data-column={column.key}
                    className={column.numeric ? "align-right" : undefined}
                  >
                    {tr(column.label)}
                  </th>
                ))}
              </tr>
            </thead>
            {[...months.values()]
              .flatMap((days) => [...days])
              .map(([date, entries]) => (
                <tbody key={date}>
                  <tr className="transaction-date-group">
                    <th scope="rowgroup" colSpan={columns.length}>
                      <time dateTime={date}>{dateLabel(date)}</time>
                      <span>
                        {entries.length} {tr("รายการ")}
                      </span>
                    </th>
                  </tr>
                  {entries.map((row) => (
                    <tr key={row.id}>
                      {columns.map((column, i) => (
                        <td
                          key={column.key}
                          data-column={column.key}
                          className={column.numeric ? "align-right row-money" : undefined}
                        >
                          {(column.primary || (i === 0 && !columns.some((c) => c.primary))) &&
                          row.onSelect ? (
                            <button
                              className="row-edit"
                              onClick={row.onSelect}
                              aria-label={tr("แก้ไข") + " " + row.title}
                            >
                              {row.cells[i]}
                            </button>
                          ) : (
                            row.cells[i]
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
          </table>
        </div>
      )}
      {!rows.length && <p className="empty-state">{tr("ยังไม่มีรายการที่ตรงกัน")}</p>}
    </div>
  );
}

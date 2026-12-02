"use client";
import { useMemo, useRef, useState } from "react";
import { InsightCharts } from "./insight-charts";
import {
  analyticsInsights,
  cashflowGroups,
  filterInsightRows,
  type InsightFilter,
} from "../services/insights";
import { tr, yearOffset, uiLocale } from "@/lib/i18n";
import { useCategories } from "@/features/finance/components/category-provider";
import { categoryPath, isInCategory, categoryLabel } from "@/features/finance/services/categories";
import { CategoryPicker } from "@/features/finance/components/category-picker";
import { getCategory } from "@/features/finance/config";
import { canCategorizeTogether } from "@/features/finance/services/bulk-category";
import { Icon } from "@/components/ui/icon";
import type { Period, Transaction } from "@/features/finance/types";
import { money, shortDate, monthLabel } from "@/lib/format";
import { HistoryChart } from "@/features/dashboard/components/charts";
import { YearSelector } from "@/features/dashboard/components/year-selector";
import { externalCashDelta } from "@/features/finance/services/calculations";
/** Explain actual expense patterns with traceable category totals and explicit scope. */
export function AnalyticsWorkspace({
  transactions,
  allTransactions,
  hidden,
  coverageDates,
  period,
  onMonthSelect,
  onYearSelect,
  onEdit,
  onBulkCategorize,
}: {
  transactions: Transaction[];
  allTransactions: Transaction[];
  hidden: boolean;
  coverageDates?: string[];
  period: Period;
  onMonthSelect: (month: string) => void;
  onYearSelect: (year: string) => void;
  onEdit: (transaction: Transaction) => void;
  onBulkCategorize: (ids: string[], categoryId: string) => boolean;
}) {
  const catalog = useCategories();
  const [bulk, setBulk] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [targetCategory, setTargetCategory] = useState("");
  const [bulkMessage, setBulkMessage] = useState("");
  const [filter, setFilter] = useState<InsightFilter | null>(null);
  const recordSection = useRef<HTMLElement>(null);
  const locale = uiLocale();
  const insights = useMemo(
    () => analyticsInsights(transactions, period, catalog),
    [transactions, period, catalog, locale],
  );
  const incomingRows = filterInsightRows(transactions, filter, "in", catalog);
  const outgoingRows = filterInsightRows(transactions, filter, "out", catalog);
  const incomingGroups = cashflowGroups(incomingRows, "in", catalog);
  const outgoingGroups = cashflowGroups(outgoingRows, "out", catalog);
  const eligible = [...incomingRows, ...outgoingRows];
  function selectInsight(next: InsightFilter) {
    setFilter(next);
    setSelected(new Set());
    setBulkMessage("");
    requestAnimationFrame(() => recordSection.current?.scrollIntoView({ block: "start" }));
  }
  const selectedRecords = eligible.filter((t) => selected.has(t.id));
  const selectedIds = new Set(selectedRecords.map((t) => t.id));
  function toggleGroup(records: Transaction[]) {
    setBulkMessage("");
    setSelected((current) => {
      const next = new Set(current);
      const all = records.every((t) => current.has(t.id));
      records.forEach((t) => (all ? next.delete(t.id) : next.add(t.id)));
      return next;
    });
  }
  const selection = bulk ? { selectedIds, toggleGroup } : undefined;
  function startSubcategorySelection(categoryId: string, records: Transaction[] = []) {
    setBulk(true);
    setSelected(new Set(records.map((t) => t.id)));
    setTargetCategory(categoryId);
    setBulkMessage("");
  }
  const recordProps = { hidden, onEdit, selection };
  const flows = insights.report.flows;
  const year = period.month.slice(0, 4);
  const years = [
    ...new Set(
      [...allTransactions.map((item) => item.date), ...(coverageDates ?? []), period.month].map(
        (date) => date.slice(0, 4),
      ),
    ),
  ].sort();
  return (
    <>
      <div className="metrics three">
        <div className="metric">
          <span>{tr("เงินเข้า · ไม่รวมโอนภายใน")}</span>
          <strong className="positive">{money(flows.externalIn, hidden)}</strong>
          <small>
            {insights.incoming.reduce((sum, g) => sum + g.records.length, 0)}{" "}
            {tr("รายการในช่วงที่เลือก")}
          </small>
        </div>
        <div className="metric">
          <span>{tr("เงินออก · ไม่รวมโอนภายใน")}</span>
          <strong className="negative">{money(flows.externalOut, hidden)}</strong>
          <small>{tr("รวมค่าใช้จ่าย ลงทุน และเงินออกรอจัดหมวด")}</small>
        </div>
        <div className="metric">
          <span>{tr("เงินเหลือในช่วงนี้")}</span>
          <strong>{money(flows.externalNet, hidden)}</strong>
          <small>{tr("เงินเข้าลบเงินออก ไม่ใช่ยอดคงเหลือธนาคาร")}</small>
        </div>
      </div>
      <InsightCharts
        data={insights}
        hidden={hidden}
        onFilter={selectInsight}
        onMonthSelect={onMonthSelect}
      />
      <div className="analytics-stack">
        <details className="panel analytics-annual-view">
          <summary>{tr("กราฟแท่งเปรียบเทียบรายปี")}</summary>
          <div className="analytics-annual-content">
            <div className="panel-heading">
              <div>
                <h2>{tr("เงินเข้าและเงินออกทุกเดือน")}</h2>
                <p>{tr("ไม่รวมโอนภายใน \u00B7 กดแท่งหรือปุ่มเดือนเพื่อดูรายละเอียด")}</p>
              </div>
              <div className="analytics-chart-controls">
                <YearSelector
                  years={years}
                  year={year}
                  onChange={onYearSelect}
                  label="ปีของกราฟวิเคราะห์"
                />
                <div className="chart-legend">
                  <span>
                    <i style={{ background: "var(--green)" }} />
                    {tr("เงินเข้า")}
                  </span>
                  <span>
                    <i style={{ background: "var(--red)" }} />
                    {tr("เงินออก")}
                  </span>
                </div>
              </div>
            </div>
            <HistoryChart
              transactions={allTransactions}
              hidden={hidden}
              year={year}
              selectedMonth={period.mode === "month" ? period.month : undefined}
              onMonthSelect={onMonthSelect}
            />
            <p className="footnote">{tr("ช่วงที่ยังไม่มีข้อมูลไม่ใช่หลักฐานว่าไม่มีการใช้จ่าย")}</p>
          </div>
        </details>
        <section className="panel analytics-record-section" ref={recordSection}>
          <div className="panel-heading">
            <div>
              <h2>{tr("รายการและ Statement ตามหมวด")}</h2>
              <p>
                {tr(
                  period.mode === "month"
                    ? monthLabel(period.month)
                    : period.mode === "year"
                      ? tr(`ปี ${Number(period.month.slice(0, 4)) + yearOffset()}`)
                      : tr("ทุกเดือน"),
                )}
                {tr(" ")}
                {tr("\u00B7 กดหมวดเพื่อเปิด / ปิดรายการ")}
              </p>
            </div>
            <button
              className="button secondary"
              aria-pressed={bulk}
              onClick={() => {
                setBulk(!bulk);
                setSelected(new Set());
                setBulkMessage("");
              }}
            >
              {tr(bulk ? "เสร็จสิ้นการเลือก" : "จัดหมวด / หมวดย่อยหลายรายการ")}
            </button>
          </div>
          {filter && (
            <div className="insight-active-filter" role="status">
              <div>
                <strong>
                  {tr(filter.direction === "in" ? "กรองเฉพาะฝั่งเงินเข้า" : "กรองเฉพาะฝั่งเงินออก")}
                </strong>
                <span>
                  {filter.categoryId
                    ? categoryPath(getCategory(filter.categoryId, catalog), catalog)
                    : ""}
                  {filter.day
                    ? shortDate(filter.day)
                    : filter.month
                      ? monthLabel(filter.month)
                      : ""}
                  {filter.weekday !== undefined
                    ? " · " +
                      new Intl.DateTimeFormat(uiLocale(), {
                        weekday: "long",
                        timeZone: "UTC",
                      }).format(new Date(Date.UTC(2026, 0, 5 + filter.weekday)))
                    : ""}
                </span>
              </div>
              <button
                className="button secondary"
                onClick={() => {
                  setFilter(null);
                  setSelected(new Set());
                }}
              >
                {tr("ล้างตัวกรองกราฟ")}
              </button>
            </div>
          )}
          {bulk && (
            <form
              className="analytics-bulk-toolbar"
              onSubmit={(e) => {
                e.preventDefault();
                if (!canCategorizeTogether(selectedRecords, targetCategory, catalog)) return;
                if (onBulkCategorize([...selectedIds], targetCategory)) {
                  setSelected(new Set());
                  setBulkMessage(
                    tr("จัดหมวดหมู่แล้ว") + " · " + selectedRecords.length + " " + tr("รายการ"),
                  );
                } else setBulkMessage(tr("บันทึกไม่สำเร็จ รายการที่เลือกยังอยู่ กรุณาลองอีกครั้ง"));
              }}
            >
              <span aria-live="polite">
                {tr("เลือกแล้ว")} {selectedIds.size} {tr("รายการ")}
              </span>
              <CategoryPicker
                rootLabel="เปลี่ยนเป็นหมวด"
                childLabel="หมวดย่อยสำหรับรายการที่เลือก"
                allowEmpty
                className="analytics-category-target"
                value={targetCategory}
                onChange={(id) => {
                  setTargetCategory(id);
                  setBulkMessage("");
                }}
                disabledCategory={(c) =>
                  selectedRecords.length > 0 &&
                  !canCategorizeTogether(selectedRecords, c.id, catalog)
                }
              />
              <button
                type="submit"
                className="button primary"
                disabled={!canCategorizeTogether(selectedRecords, targetCategory, catalog)}
              >
                {tr(
                  catalog.find((c) => c.id === targetCategory)?.parentId
                    ? "บันทึกหมวดย่อยที่เลือก"
                    : "บันทึกหมวดที่เลือก",
                )}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={!selectedIds.size}
                onClick={() => {
                  setSelected(new Set());
                  setBulkMessage("");
                }}
              >
                {tr("ล้างการเลือก")}
              </button>
              <small>
                {tr("เปลี่ยนเฉพาะรายการในช่วงที่แสดง ประเภทปรับตามหมวด โดยคงยอดเงินและทิศทางเดิม")}
              </small>
            </form>
          )}
          {bulkMessage && (
            <p role="status" className="source-note">
              {bulkMessage}
            </p>
          )}
          <div className="analytics-ledger-columns">
            {(
              [
                ["in", incomingRows, incomingGroups],
                ["out", outgoingRows, outgoingGroups],
              ] as const
            ).map(([direction, rows, groups]) => (
              <div
                className="analytics-ledger-column"
                key={direction}
                role="region"
                aria-label={tr(direction === "in" ? "รายการเงินเข้า" : "รายการเงินออก")}
              >
                <div className="analytics-ledger-heading">
                  <div>
                    <h3>{tr(direction === "in" ? "เงินเข้า" : "เงินออก")}</h3>
                    <small>
                      {rows.length} {tr("รายการ")}
                    </small>
                  </div>
                  <strong className={direction === "in" ? "positive" : "negative"}>
                    {money(
                      groups.reduce((sum, g) => sum + g.amount, 0),
                      hidden,
                      true,
                    )}
                  </strong>
                </div>
                {bulk && (
                  <label className="analytics-select-group">
                    <input
                      type="checkbox"
                      aria-label={tr(
                        direction === "in"
                          ? "เลือกเงินเข้าทั้งหมดที่แสดง"
                          : "เลือกเงินออกทั้งหมดที่แสดง",
                      )}
                      disabled={!rows.length}
                      checked={rows.length > 0 && rows.every((t) => selectedIds.has(t.id))}
                      ref={(el) => {
                        if (el)
                          el.indeterminate =
                            rows.some((t) => selectedIds.has(t.id)) &&
                            !rows.every((t) => selectedIds.has(t.id));
                      }}
                      onChange={() => toggleGroup(rows)}
                    />
                    {tr(
                      direction === "in"
                        ? "เลือกเงินเข้าทั้งหมดที่แสดง"
                        : "เลือกเงินออกทั้งหมดที่แสดง",
                    )}
                  </label>
                )}
                {groups.map((group) => (
                  <details
                    className="category-detail"
                    key={group.id + JSON.stringify(filter)}
                    open={filter?.direction === direction || undefined}
                  >
                    <summary>
                      <span>
                        <i className="category-group-dot" style={{ background: group.color }} />
                        {group.name}
                        <small>
                          {group.records.length} {tr("รายการ")}
                        </small>
                      </span>
                      <strong className={direction === "in" ? "positive" : "negative"}>
                        {money(group.amount, hidden, true)}
                      </strong>
                      <Icon name="down" size={18} />
                    </summary>
                    <CategoryRecords
                      categoryId={group.id}
                      onStartSelection={startSubcategorySelection}
                      transactions={group.records}
                      {...recordProps}
                    />
                  </details>
                ))}
                {!groups.length && (
                  <p className="empty-state">{tr("ไม่มีรายการที่ตรงกับตัวกรองในฝั่งนี้")}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="info-note">
        <Icon name="help" size={20} />
        <p>
          {tr(
            "ผลวิเคราะห์อ้างอิงเฉพาะรายการที่มีในระบบ รายการโอนที่ยังไม่ทราบวัตถุประสงค์ควรตรวจหมวดก่อนใช้วางแผน",
          )}
        </p>
      </div>
    </>
  );
}
/** Trace a category total to its original statement lines and editable records. */
function AnalyticsRecords({
  transactions,
  hidden,
  onEdit,
  selection,
}: {
  transactions: Transaction[];
  hidden: boolean;
  onEdit: (t: Transaction) => void;
  selection?: { selectedIds: Set<string>; toggleGroup: (records: Transaction[]) => void };
}) {
  const catalog = useCategories();
  const selectedCount = transactions.filter((t) => selection?.selectedIds.has(t.id)).length;
  return (
    <div className="analytics-records">
      {selection && transactions.length > 0 && (
        <label className="analytics-select-group">
          <input
            type="checkbox"
            checked={selectedCount === transactions.length}
            ref={(el) => {
              if (el) el.indeterminate = selectedCount > 0 && selectedCount < transactions.length;
            }}
            onChange={() => selection.toggleGroup(transactions)}
          />
          {tr("เลือกทั้งหมดในหมวดนี้")} · {selectedCount}/{transactions.length}
        </label>
      )}
      {tr(
        [...transactions]
          .sort(
            (a, b) =>
              b.date.localeCompare(a.date) ||
              (b.bank?.time || "").localeCompare(a.bank?.time || ""),
          )
          .map((t) => (
            <div
              key={t.id}
              className={`analytics-record-row ${selection?.selectedIds.has(t.id) ? "is-selected" : ""}`}
            >
              {selection && (
                <label className="analytics-record-check">
                  <input
                    type="checkbox"
                    aria-label={tr("เลือกรายการ") + " " + t.description + " " + shortDate(t.date)}
                    checked={selection.selectedIds.has(t.id)}
                    onChange={() => selection.toggleGroup([t])}
                  />
                </label>
              )}
              <button
                onClick={() => (selection ? selection.toggleGroup([t]) : onEdit(t))}
                aria-pressed={selection ? selection.selectedIds.has(t.id) : undefined}
              >
                <span>
                  <strong>{t.source === "demo" ? tr(t.description) : t.description}</strong>
                  <small>{categoryPath(getCategory(t.categoryId, catalog), catalog)}</small>
                  <small>
                    {tr(shortDate(t.date))} {tr(Number(t.date.slice(0, 4)) + yearOffset())}{" "}
                    {tr(t.bank?.time || "")}
                  </small>
                  {tr(t.note && <small>{t.note}</small>)}
                  <small>
                    {tr(
                      t.bank ? tr(`${t.bank.fileName} · หน้า ${t.bank.page}`) : tr("บันทึกในระบบ"),
                    )}
                  </small>
                </span>
                <span className={externalCashDelta(t) < 0 ? "negative" : "positive"}>
                  {tr(externalCashDelta(t) < 0 ? "−" : "+")}
                  {tr(money(t.amount, hidden, true))}
                  {!selection && <Icon name="edit" size={15} />}
                </span>
              </button>
            </div>
          )),
      )}
      {tr(!transactions.length && <p className="source-note">{tr("ไม่มีรายการในช่วงที่เลือก")}</p>)}
    </div>
  );
}

/** Disjoint child groups explain the parent total without repeating any entry. */
function CategoryRecords({
  categoryId,
  transactions,
  onStartSelection,
  ...props
}: {
  categoryId: string;
  transactions: Transaction[];
  onStartSelection: (categoryId: string, records?: Transaction[]) => void;
} & Omit<Parameters<typeof AnalyticsRecords>[0], "transactions">) {
  const catalog = useCategories();
  const children = catalog.filter((c) => c.parentId === categoryId);
  if (!children.length) return <AnalyticsRecords transactions={transactions} {...props} />;
  const groups = [
    { id: categoryId, label: tr("ยังไม่แยกหมวดย่อย") },
    ...children.map((c) => ({ id: c.id, label: categoryLabel(c) })),
  ];
  const selectedCount = transactions.filter((t) => props.selection?.selectedIds.has(t.id)).length;
  return (
    <div className="subcategory-details">
      <div className="subcategory-selection-actions">
        {props.selection ? (
          <label className="analytics-select-group">
            <input
              type="checkbox"
              aria-label={
                tr("เลือกทั้งหมวดและหมวดย่อย") +
                " " +
                categoryLabel(getCategory(categoryId, catalog))
              }
              checked={transactions.length > 0 && selectedCount === transactions.length}
              ref={(el) => {
                if (el) el.indeterminate = selectedCount > 0 && selectedCount < transactions.length;
              }}
              onChange={() => props.selection!.toggleGroup(transactions)}
            />
            {tr("เลือกทั้งหมวดและหมวดย่อย")} · {selectedCount}/{transactions.length}
          </label>
        ) : (
          <button
            type="button"
            className="button secondary"
            onClick={() => onStartSelection(categoryId)}
          >
            {tr("จัดหมวดย่อยหลายรายการ")}
          </button>
        )}
        <small>{tr("เลือกรายการจากหลายหมวดย่อย แล้วเปลี่ยนพร้อมกันได้")}</small>
      </div>
      {groups.map((group) => {
        const records = transactions.filter((t) => t.categoryId === group.id);
        if (!records.length) return null;
        return (
          <details key={group.id} className="category-detail subcategory-detail">
            <summary>
              <span>
                {group.label}
                <small>
                  {records.length} {tr("รายการ")}
                </small>
              </span>
              <strong>
                {money(
                  records.reduce((sum, t) => sum + t.amount, 0),
                  props.hidden,
                  true,
                )}
              </strong>
              <Icon name="down" size={16} />
            </summary>
            {!props.selection && (
              <div className="subcategory-select-shortcut">
                <button
                  type="button"
                  className="text-button"
                  aria-label={tr("เลือกทุกรายการในกลุ่มนี้") + " " + group.label}
                  onClick={() => onStartSelection(group.id, records)}
                >
                  {tr("เลือกทุกรายการในกลุ่มนี้")} · {records.length} {tr("รายการ")}
                </button>
              </div>
            )}
            <AnalyticsRecords transactions={records} {...props} />
          </details>
        );
      })}
    </div>
  );
}

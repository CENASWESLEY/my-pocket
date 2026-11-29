"use client";
import { useState } from "react";
import { AnalyticsExport } from "./analytics-export";
import { tr, yearOffset } from "@/lib/i18n";
import { useCategories } from "@/features/finance/components/category-provider";
import { categoryPath, isInCategory, categoryLabel } from "@/features/finance/services/categories";
import { CategoryPicker } from "@/features/finance/components/category-picker";
import { getCategory } from "@/features/finance/config";
import { canCategorizeTogether } from "@/features/finance/services/bulk-category";
import { Icon } from "@/components/ui/icon";
import {
  categoryTotals,
  summarize,
  externalCashflow,
  inflowBreakdown,
} from "@/features/finance/services/calculations";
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
  const eligible = transactions.filter((t) => externalCashDelta(t) !== 0);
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
  const categories = categoryTotals(transactions, catalog),
    summary = summarize(transactions);
  const flows = externalCashflow(transactions);
  const inflows = inflowBreakdown(transactions, catalog);
  const year = period.month.slice(0, 4);
  const years = [
    ...new Set(
      [...allTransactions.map((item) => item.date), ...(coverageDates ?? []), period.month].map(
        (date) => date.slice(0, 4),
      ),
    ),
  ].sort();
  const remainingRate = summary.income
    ? ((summary.income - summary.expenses) / summary.income) * 100
    : 0;
  const bankMode = transactions.some((item) => !!item.bank);
  const classifiedRate = flows.externalOut
    ? ((flows.externalOut - summary.unclassifiedOut) / flows.externalOut) * 100
    : 0;
  return (
    <>
      <AnalyticsExport transactions={allTransactions} period={period} hidden={hidden} />
      <div className="metrics three">
        <div className="metric">
          <span>{tr(bankMode ? tr("ค่าใช้จ่ายตามหมวดที่เสนอ") : tr("รายจ่ายในช่วงที่เลือก"))}</span>
          <strong className="negative">{tr(money(summary.expenses, hidden))}</strong>
          <small>{tr("ไม่นับโอนภายในและเงินลงทุน")}</small>
        </div>
        <div className="metric">
          <span>{tr(bankMode ? tr("จำแนกวัตถุประสงค์เงินออก") : tr("เหลือหลังการใช้ชีวิต"))}</span>
          <strong className={bankMode ? "" : "remaining"}>
            {tr((bankMode ? classifiedRate : remainingRate).toFixed(1))}
            {tr("%")}
          </strong>
          <small>
            {tr(
              bankMode
                ? tr("ยังไม่ใช่อัตราออม รายการโอนต้องตรวจเพิ่ม")
                : tr("ก่อนกันเงินลงทุนและเป้าหมายออม"),
            )}
          </small>
        </div>
        <div className="metric">
          <span>{tr("หมวดที่ใช้จ่ายมากที่สุด")}</span>
          <strong className="metric-category">
            {tr(categories[0]?.label ?? tr("ยังไม่มีข้อมูล"))}
          </strong>
          <small>
            {tr(categories[0] ? money(categories[0].amount, hidden) : tr("เริ่มจากนำเข้ารายการ"))}
          </small>
        </div>
      </div>
      <div className="analytics-stack">
        <section className="panel">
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
        </section>
        <section className="panel">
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
              <label className="analytics-select-all">
                <input
                  type="checkbox"
                  checked={eligible.length > 0 && selectedIds.size === eligible.length}
                  ref={(el) => {
                    if (el)
                      el.indeterminate = selectedIds.size > 0 && selectedIds.size < eligible.length;
                  }}
                  disabled={!eligible.length}
                  onChange={() => toggleGroup(eligible)}
                />
                {tr("เลือกทั้งหมดในช่วงนี้")}
              </label>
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
          {tr(
            categories.length ? (
              <>
                <div className="category-detail-list">
                  {tr(
                    categories.map((item) => (
                      <details key={item.id} className="category-detail">
                        <summary>
                          <span>
                            <i className="category-group-dot" style={{ background: item.color }} />
                            {tr(item.label)}
                            <small>
                              {tr(
                                transactions.filter(
                                  (t) =>
                                    t.kind === "expense" &&
                                    isInCategory(t.categoryId, item.id, catalog),
                                ).length,
                              )}
                              {tr(" ")}
                              {tr("รายการ")}
                            </small>
                          </span>
                          <strong className="negative">
                            {tr(money(item.amount, hidden, true))}
                          </strong>
                          <small>
                            {tr(((item.amount / summary.expenses) * 100).toFixed(1))}
                            {tr("%")}
                          </small>
                          <Icon name="down" size={18} />
                        </summary>
                        <CategoryRecords
                          categoryId={item.id}
                          onStartSelection={startSubcategorySelection}
                          transactions={transactions.filter(
                            (t) =>
                              t.kind === "expense" && isInCategory(t.categoryId, item.id, catalog),
                          )}
                          {...recordProps}
                        />
                      </details>
                    )),
                  )}
                </div>
              </>
            ) : (
              <div className="empty-state">
                <Icon name="chart" size={30} />
                <p>{tr("ยังไม่มีรายจ่ายในช่วงนี้")}</p>
              </div>
            ),
          )}
          <div className="inflow-groups" aria-label={tr("แยกเงินเข้าแต่ละประเภท")}>
            {inflows.groups.map((group) => (
              <details className="category-detail" key={group.id}>
                <summary>
                  <span>
                    <i className="category-group-dot" style={{ background: group.color }} />
                    {tr(group.label)}
                    <small>
                      {group.records.length}
                      {tr(" รายการ")}
                    </small>
                  </span>
                  <strong className="positive">{money(group.total, hidden, true)}</strong>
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
          </div>
          <details className="category-detail">
            <summary>
              <span>
                {tr("เงินออกประเภทอื่น / รอตรวจ")}
                <small>{tr("เงินลงทุนและรายการรอจัดหมวด ไม่รวมโอนภายใน")}</small>
              </span>
              <strong className="negative">
                {tr(money(flows.externalOut - summary.expenses, hidden, true))}
              </strong>
              <Icon name="down" size={18} />
            </summary>
            <AnalyticsRecords
              transactions={transactions.filter(
                (t) => externalCashDelta(t) < 0 && t.kind !== "expense",
              )}
              {...recordProps}
            />
          </details>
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

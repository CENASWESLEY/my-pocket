"use client";
import { tr, uiLocale, yearOffset } from "@/lib/i18n";
import { Icon } from "@/components/ui/icon";
import type { Period } from "@/features/finance/types";
import { monthLabel } from "@/lib/format";
/** Explicit month/year fields; all-history mode hides controls that do not apply. */
export function PeriodSelector({
  period,
  dates,
  count,
  onChange,
}: {
  period: Period;
  dates: string[];
  count: number;
  onChange: (period: Period) => void;
}) {
  const sorted = [...dates].sort(),
    first = sorted[0]?.slice(0, 7) || period.month,
    last = sorted.at(-1)?.slice(0, 7) || period.month;
  const firstYear = Math.min(Number(first.slice(0, 4)), Number(period.month.slice(0, 4))),
    lastYear = Math.max(Number(last.slice(0, 4)), Number(period.month.slice(0, 4)));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) =>
    String(lastYear - index),
  );
  const months = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1).padStart(2, "0"),
    label: new Intl.DateTimeFormat(uiLocale(), { month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(2026, i, 1)),
    ),
  }));
  const year = period.month.slice(0, 4),
    month = period.month.slice(5, 7);
  const title =
    period.mode === "all"
      ? tr("ทุกเดือนที่มีข้อมูล")
      : period.mode === "year"
        ? tr(`ปี ${Number(year) + yearOffset()}`)
        : monthLabel(period.month);
  function step(direction: number) {
    const d = new Date(
      Date.UTC(
        Number(year) + (period.mode === "year" ? direction : 0),
        Number(month) - 1 + (period.mode === "month" ? direction : 0),
        1,
      ),
    );
    onChange({ ...period, month: d.toISOString().slice(0, 7) });
  }
  return (
    <div className="period-controls">
      <div className="period-control-top">
        <div className="segmented" aria-label={tr("ช่วงเวลาที่แสดง")}>
          {tr(
            (
              [
                ["month", tr("รายเดือน")],
                ["year", tr("รายปี")],
                ["all", tr("ทั้งหมด")],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                aria-pressed={period.mode === mode}
                className={period.mode === mode ? "active" : ""}
                onClick={() => onChange({ ...period, mode })}
              >
                {tr(label)}
              </button>
            )),
          )}
        </div>
        {tr(
          period.mode !== "all" && (
            <div className="period-fields">
              <button
                className="icon-button"
                aria-label={tr(period.mode === "month" ? tr("เดือนก่อนหน้า") : tr("ปีก่อนหน้า"))}
                disabled={
                  period.mode === "month" ? period.month <= first : year <= first.slice(0, 4)
                }
                onClick={() => step(-1)}
              >
                <Icon name="left" size={18} />
              </button>
              {tr(
                period.mode === "month" && (
                  <label>
                    {tr("Month")}
                    <select
                      aria-label={tr("เดือนที่แสดง")}
                      value={month}
                      onChange={(e) => onChange({ ...period, month: `${year}-${e.target.value}` })}
                    >
                      {tr(
                        months.map((m) => (
                          <option
                            key={m.value}
                            value={m.value}
                            disabled={`${year}-${m.value}` < first || `${year}-${m.value}` > last}
                          >
                            {tr(m.label)}
                          </option>
                        )),
                      )}
                    </select>
                  </label>
                ),
              )}
              <label>
                {tr("ปี (พ.ศ.)")}
                <select
                  aria-label={tr("ปีที่แสดง")}
                  value={year}
                  onChange={(e) => {
                    const target = `${e.target.value}-${month}`;
                    onChange({
                      ...period,
                      month: target < first ? first : target > last ? last : target,
                    });
                  }}
                >
                  {tr(
                    years.map((y) => (
                      <option key={y} value={y}>
                        {tr(Number(y) + yearOffset())}
                      </option>
                    )),
                  )}
                </select>
              </label>
              <button
                className="icon-button"
                aria-label={tr(period.mode === "month" ? tr("เดือนถัดไป") : tr("ปีถัดไป"))}
                disabled={period.mode === "month" ? period.month >= last : year >= last.slice(0, 4)}
                onClick={() => step(1)}
              >
                <Icon name="right" size={18} />
              </button>
            </div>
          ),
        )}
      </div>
      <div className="period-selection" role="status">
        <strong>{tr(title)}</strong>
        <span>
          {tr(count.toLocaleString(uiLocale()))}
          {tr(" รายการ")}
          {tr(
            period.mode === "all" && sorted.length
              ? tr(` · ${sorted[0]} ถึง ${sorted.at(-1)}`)
              : "",
          )}
        </span>
      </div>
    </div>
  );
}

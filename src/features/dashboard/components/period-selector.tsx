"use client";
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
    label: new Intl.DateTimeFormat("th-TH", { month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(2026, i, 1)),
    ),
  }));
  const year = period.month.slice(0, 4),
    month = period.month.slice(5, 7);
  const title =
    period.mode === "all"
      ? "ทุกเดือนที่มีข้อมูล"
      : period.mode === "year"
        ? `ปี ${Number(year) + 543}`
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
        <div className="segmented" aria-label="ช่วงเวลาที่แสดง">
          {(
            [
              ["month", "รายเดือน"],
              ["year", "รายปี"],
              ["all", "ทั้งหมด"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              aria-pressed={period.mode === mode}
              className={period.mode === mode ? "active" : ""}
              onClick={() => onChange({ ...period, mode })}
            >
              {label}
            </button>
          ))}
        </div>
        {period.mode !== "all" && (
          <div className="period-fields">
            <button
              className="icon-button"
              aria-label={period.mode === "month" ? "เดือนก่อนหน้า" : "ปีก่อนหน้า"}
              disabled={period.mode === "month" ? period.month <= first : year <= first.slice(0, 4)}
              onClick={() => step(-1)}
            >
              <Icon name="left" size={18} />
            </button>
            {period.mode === "month" && (
              <label>
                เดือน
                <select
                  aria-label="เดือนที่แสดง"
                  value={month}
                  onChange={(e) => onChange({ ...period, month: `${year}-${e.target.value}` })}
                >
                  {months.map((m) => (
                    <option
                      key={m.value}
                      value={m.value}
                      disabled={`${year}-${m.value}` < first || `${year}-${m.value}` > last}
                    >
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              ปี (พ.ศ.)
              <select
                aria-label="ปีที่แสดง"
                value={year}
                onChange={(e) => {
                  const target = `${e.target.value}-${month}`;
                  onChange({
                    ...period,
                    month: target < first ? first : target > last ? last : target,
                  });
                }}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {Number(y) + 543}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="icon-button"
              aria-label={period.mode === "month" ? "เดือนถัดไป" : "ปีถัดไป"}
              disabled={period.mode === "month" ? period.month >= last : year >= last.slice(0, 4)}
              onClick={() => step(1)}
            >
              <Icon name="right" size={18} />
            </button>
          </div>
        )}
      </div>
      <div className="period-selection" role="status">
        <strong>{title}</strong>
        <span>
          {count.toLocaleString("th-TH")} รายการ
          {period.mode === "all" && sorted.length ? ` · ${sorted[0]} ถึง ${sorted.at(-1)}` : ""}
        </span>
      </div>
    </div>
  );
}

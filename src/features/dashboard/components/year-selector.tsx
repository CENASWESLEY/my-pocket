"use client";

import { Icon } from "@/components/ui/icon";
import { tr, yearOffset } from "@/lib/i18n";

/** Select an available report year, with bounded previous and next controls. */
export function YearSelector({
  years,
  year,
  onChange,
  label,
}: {
  years: string[];
  year: string;
  onChange: (year: string) => void;
  label: string;
}) {
  const index = years.indexOf(year);
  return (
    <div className="report-year-selector" role="group" aria-label={tr(label)}>
      <button
        className="icon-button"
        aria-label={tr("ปีก่อนหน้า")}
        disabled={index <= 0}
        onClick={() => onChange(years[index - 1])}
      >
        <Icon name="left" size={18} />
      </button>
      <label>
        <span>{tr("ปี")}</span>
        <select
          aria-label={tr(label)}
          value={year}
          onChange={(event) => onChange(event.target.value)}
        >
          {[...years].reverse().map((value) => (
            <option key={value} value={value}>
              {Number(value) + yearOffset()}
            </option>
          ))}
        </select>
      </label>
      <button
        className="icon-button"
        aria-label={tr("ปีถัดไป")}
        disabled={index < 0 || index >= years.length - 1}
        onClick={() => onChange(years[index + 1])}
      >
        <Icon name="right" size={18} />
      </button>
    </div>
  );
}

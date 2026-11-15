import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { tr } from "@/lib/i18n";
import type { StatementColumn, StatementRow } from "./dated-statement";

export const LEDGER_COLUMNS: StatementColumn[] = [
  { key: "time", label: "เวลา" },
  { key: "description", label: "รายการ / หมวดหมู่", primary: true },
  { key: "type", label: "ประเภท" },
  { key: "amount", label: "จำนวนเงิน", numeric: true },
  { key: "status", label: "สถานะ" },
];

/** Presentation only: account records keep their own units, source, and accounting rules. */
export function ledgerRow(record: {
  id: string;
  date: string;
  time?: string;
  title: string;
  subtitle: ReactNode;
  detail?: ReactNode;
  type: string;
  internal?: boolean;
  amount: ReactNode;
  tone: "positive" | "negative" | "muted";
  category?: { color: string; icon: string };
  status: string;
  confirmed: boolean;
  onSelect?: () => void;
}): StatementRow {
  const status = (
    <span className={`status ${record.confirmed ? "confirmed" : "pending"}`}>{record.status}</span>
  );
  const amount = <span className={record.tone}>{record.amount}</span>;
  const description = (
    <>
      <strong>{record.title}</strong>
      <small>{record.subtitle}</small>
      {record.detail && <small>{record.detail}</small>}
    </>
  );
  return {
    id: record.id,
    date: record.date,
    time: record.time,
    title: record.title,
    onSelect: record.onSelect,
    cells: [
      record.time || "—",
      record.onSelect ? description : <div className="row-edit row-description">{description}</div>,
      <>
        <span className={record.internal ? "internal-transfer-label" : undefined}>
          {record.type}
        </span>
        {record.internal && <small className="row-transfer-note">{tr("ไม่นับรายจ่าย")}</small>}
      </>,
      amount,
      status,
    ],
    card: (
      <>
        <span className="transaction-entry-top">
          <span
            className="category-icon"
            style={
              record.category
                ? { background: `${record.category.color}1a`, color: record.category.color }
                : undefined
            }
          >
            <Icon name={record.category?.icon ?? "transfer"} size={16} />
          </span>
          <strong>{amount}</strong>
          {record.onSelect && <Icon name="edit" size={13} />}
        </span>
        <strong className="transaction-entry-name">{record.title}</strong>
        <span className="transaction-entry-note">
          {record.subtitle}
          {record.detail && (
            <>
              <br />
              {record.detail}
            </>
          )}
        </span>
        <span className="transaction-entry-meta">
          <span>
            {record.type}
            {record.time ? ` · ${record.time}` : ""}
          </span>
          {status}
        </span>
      </>
    ),
  };
}

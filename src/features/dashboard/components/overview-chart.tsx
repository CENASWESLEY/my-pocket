"use client";
import { tr, uiLocale } from "@/lib/i18n";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyBalance, Transaction, Period } from "@/features/finance/types";
import { overviewSeries, monthlyFlowSeries } from "@/features/finance/services/chart-series";
import { money, chartDate, monthLabel } from "@/lib/format";
import { DAY_AXIS_KEY } from "@/lib/chart-axis";
/** Switch between balances, daily cash flow and cumulative in/out without changing the selected period. */
export function OverviewChart({
  data,
  transactions,
  hidden,
  period,
}: {
  data: DailyBalance[];
  transactions: Transaction[];
  hidden: boolean;
  period: Period;
}) {
  const [view, setView] = useState<"balance" | "flows" | "cumulative">("balance");
  const rows = useMemo(() => overviewSeries(data, transactions), [data, transactions]);
  const monthlyRows = useMemo(() => monthlyFlowSeries(rows), [rows]);
  const monthlyFlows = view === "flows" && period.mode !== "month";
  const plottedRows = monthlyFlows ? monthlyRows : rows;
  const showYear = rows[0]?.day.slice(0, 4) !== rows.at(-1)?.day.slice(0, 4);
  const axis = (
    <>
      <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 6" />
      <XAxis
        dataKey={DAY_AXIS_KEY}
        allowDuplicatedCategory={false}
        tickFormatter={(day) =>
          monthlyFlows
            ? new Intl.DateTimeFormat(uiLocale(), {
                month: "short",
                ...(showYear ? { year: "numeric" as const } : {}),
                timeZone: "Asia/Bangkok",
              }).format(new Date(`${day}T12:00:00+07:00`))
            : chartDate(String(day), showYear)
        }
        tickLine={false}
        axisLine={false}
        minTickGap={28}
        tick={{ fill: "var(--muted)", fontSize: 11 }}
      />
      <YAxis
        width={60}
        tickLine={false}
        axisLine={false}
        tick={{ fill: "var(--muted)", fontSize: 11 }}
        tickFormatter={(v) => (hidden ? "••" : `${Math.round(Number(v) / 100000)}k`)}
      />
      <Tooltip
        cursor={{ fill: "var(--chart-hover)", stroke: "var(--line)" }}
        contentStyle={{
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: 12,
          color: "var(--text)",
        }}
        labelFormatter={(day) =>
          day ? (monthlyFlows ? monthLabel(String(day).slice(0, 7)) : chartDate(String(day))) : ""
        }
        formatter={(v, name) => [
          money(Number(v), hidden, true),
          name === "balance"
            ? tr("เงินสดคงเหลือ")
            : name === "cumulativeIn"
              ? tr("เงินเข้าสะสม")
              : name === "cumulativeOut"
                ? tr("เงินออกสะสม")
                : name === "incoming"
                  ? tr("เงินเข้า")
                  : tr("เงินออก"),
        ]}
      />
    </>
  );
  return (
    <section className="panel overview-chart-panel">
      <div className="panel-heading">
        <div>
          <h2>{tr("ภาพรวมเงินของคุณ")}</h2>
          <p>
            {tr(
              view === "balance"
                ? tr("ยอดคงเหลือตามรายการ รวมการย้ายเงินเข้า\u2013ออกบัญชี")
                : view === "flows"
                  ? tr(
                      monthlyFlows
                        ? "ยอดรวมเงินเข้าและเงินออกรายเดือน · ไม่รวมโอนภายใน"
                        : "เงินเข้าและเงินออกในแต่ละวัน · ไม่รวมโอนภายใน",
                    )
                  : tr("ยอดเงินเข้าและเงินออกสะสม \u00B7 ไม่รวมโอนภายใน"),
            )}
          </p>
        </div>
        <div className="chart-view-options" aria-label={tr("มุมมองกราฟภาพรวม")}>
          {tr(
            (
              [
                ["balance", tr("เงินสดคงเหลือ")],
                ["flows", tr("เงินเข้า / เงินออก")],
                ["cumulative", tr("เงินเข้าออกสะสม")],
              ] as const
            ).map(([id, label]) => (
              <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
                {tr(label)}
              </button>
            )),
          )}
        </div>
      </div>
      {tr(
        view === "balance" ? (
          <div className="chart-total">
            <strong className="closing-balance">
              {tr(money(data.at(-1)?.balance || 0, hidden, true))}
            </strong>
            <span>{tr("เงินสดท้ายช่วงที่เลือก")}</span>
          </div>
        ) : (
          <div className="chart-legend">
            <span>
              <i style={{ background: "var(--green)" }} />
              {tr("เงินเข้า \u00B7 เส้นทึบ")}
            </span>
            <span>
              <i style={{ background: "var(--red)" }} />
              {tr("เงินออก \u00B7 เส้นประ")}
            </span>
          </div>
        ),
      )}
      <div
        className="overview-chart-canvas"
        role="img"
        aria-label={tr(
          view === "balance"
            ? tr("กราฟเงินสดคงเหลือ")
            : view === "flows"
              ? tr(
                  monthlyFlows
                    ? "กราฟเส้นเงินเข้าออกรายเดือน ไม่รวมโอนภายใน"
                    : "กราฟเส้นเงินเข้าออกในแต่ละวัน ไม่รวมโอนภายใน",
                )
              : tr("กราฟเส้นเงินเข้าออกสะสม ไม่รวมโอนภายใน"),
        )}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {tr(
            view === "balance" ? (
              <AreaChart key={view} data={rows} margin={{ top: 18, right: 12, left: 0, bottom: 8 }}>
                <defs>
                  <linearGradient id="overviewOrange" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--balance)" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="var(--balance)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                {tr(axis)}
                <Area
                  type="bumpX"
                  dataKey="balance"
                  stroke="var(--balance)"
                  fill="url(#overviewOrange)"
                  strokeWidth={3}
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : (
              <LineChart
                key={`${view}-${period.mode}`}
                data={plottedRows}
                margin={{ top: 18, right: 12, left: 0, bottom: 8 }}
              >
                {tr(axis)}
                <Line
                  type="monotone"
                  dataKey={view === "flows" ? "incoming" : "cumulativeIn"}
                  stroke="var(--green)"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey={view === "flows" ? "outgoing" : "cumulativeOut"}
                  stroke="var(--red)"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            ),
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
}

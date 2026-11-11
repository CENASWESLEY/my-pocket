"use client";
import { tr } from "@/lib/i18n";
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
import type { DailyBalance, Transaction } from "@/features/finance/types";
import { externalCashDelta } from "@/features/finance/services/calculations";
import { money } from "@/lib/format";
/** Switch between balances, daily cash flow and cumulative in/out without changing the selected period. */
export function OverviewChart({
  data,
  transactions,
  hidden,
}: {
  data: DailyBalance[];
  transactions: Transaction[];
  hidden: boolean;
}) {
  const [view, setView] = useState<"balance" | "flows" | "cumulative">("balance");
  const rows = useMemo(() => {
    const daily = new Map<
      string,
      {
        incoming: number;
        outgoing: number;
      }
    >();
    for (const t of transactions) {
      const row = daily.get(t.date) || { incoming: 0, outgoing: 0 };
      const delta = externalCashDelta(t);
      if (delta > 0) row.incoming += delta;
      else row.outgoing -= delta;
      daily.set(t.date, row);
    }
    let cumulativeIn = 0,
      cumulativeOut = 0;
    return data.map((d) => {
      const row = daily.get(d.day) || { incoming: 0, outgoing: 0 };
      cumulativeIn += row.incoming;
      cumulativeOut += row.outgoing;
      return { ...d, ...row, cumulativeIn, cumulativeOut };
    });
  }, [data, transactions]);
  const axis = (
    <>
      <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 6" />
      <XAxis
        dataKey="label"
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
        labelFormatter={(_, p) => p?.[0]?.payload?.day || ""}
        formatter={(v, name) => [
          money(Number(v), hidden, true),
          name === "balance"
            ? tr("เงินสดคงเหลือ")
            : name === "incoming" || name === "cumulativeIn"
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
                  ? tr("เงินเข้าและเงินออกในแต่ละวัน \u00B7 ไม่รวมโอนภายใน")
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
              ? tr("กราฟเส้นเงินเข้าออกในแต่ละวัน ไม่รวมโอนภายใน")
              : tr("กราฟเส้นเงินเข้าออกสะสม ไม่รวมโอนภายใน"),
        )}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {tr(
            view === "balance" ? (
              <AreaChart data={rows} margin={{ top: 18, right: 12, left: 0, bottom: 8 }}>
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
              <LineChart data={rows} margin={{ top: 18, right: 12, left: 0, bottom: 8 }}>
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

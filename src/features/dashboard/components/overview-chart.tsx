"use client";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyBalance, Transaction } from "@/features/finance/types";
import { cashDelta } from "@/features/finance/services/calculations";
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
    const daily = new Map<string, { incoming: number; outgoing: number }>();
    for (const t of transactions) {
      const row = daily.get(t.date) || { incoming: 0, outgoing: 0 };
      const delta = cashDelta(t);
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
            ? "เงินสดคงเหลือ"
            : name === "incoming" || name === "cumulativeIn"
              ? "เงินเข้า"
              : "เงินออก",
        ]}
      />
    </>
  );
  return (
    <section className="panel overview-chart-panel">
      <div className="panel-heading">
        <div>
          <h2>ภาพรวมเงินของคุณ</h2>
          <p>
            {view === "balance"
              ? "ยอดตั้งต้นและกระแสเงินสดสะสม"
              : view === "flows"
                ? "เงินเข้าและเงินออกในแต่ละวัน"
                : "ยอดเงินเข้าและเงินออกสะสมในช่วงที่เลือก"}
          </p>
        </div>
        <div className="chart-view-options" aria-label="มุมมองกราฟภาพรวม">
          {(
            [
              ["balance", "เงินสดคงเหลือ"],
              ["flows", "เงินเข้า / เงินออก"],
              ["cumulative", "เงินเข้าออกสะสม"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {view === "balance" ? (
        <div className="chart-total">
          <strong className="closing-balance">
            {money(data.at(-1)?.balance || 0, hidden, true)}
          </strong>
          <span>เงินสดท้ายช่วงที่เลือก</span>
        </div>
      ) : (
        <div className="chart-legend">
          <span>
            <i style={{ background: "var(--green)" }} />
            เงินเข้า
          </span>
          <span>
            <i style={{ background: "var(--red)" }} />
            เงินออก
          </span>
        </div>
      )}
      <div
        className="overview-chart-canvas"
        role="img"
        aria-label={
          view === "balance"
            ? "กราฟเงินสดคงเหลือ"
            : view === "flows"
              ? "กราฟแท่งเงินเข้าออกในแต่ละวัน"
              : "กราฟแท่งเงินเข้าออกสะสม"
        }
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {view === "balance" ? (
            <AreaChart data={rows} margin={{ top: 18, right: 12, left: 0, bottom: 8 }}>
              <defs>
                <linearGradient id="overviewOrange" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--balance)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--balance)" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              {axis}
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
            <BarChart data={rows} margin={{ top: 18, right: 12, left: 0, bottom: 8 }} barGap={2}>
              {axis}
              <Bar
                dataKey={view === "flows" ? "incoming" : "cumulativeIn"}
                fill="var(--green)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Bar
                dataKey={view === "flows" ? "outgoing" : "cumulativeOut"}
                fill="var(--red)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
}

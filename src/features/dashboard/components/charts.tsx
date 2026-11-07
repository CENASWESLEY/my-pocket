"use client";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { money } from "@/lib/format";
import { categoryTotals, monthlyHistory } from "@/features/finance/services/calculations";
import type { DailyBalance, Transaction } from "@/features/finance/types";

/** Plot the derived running cash balance; gradients encode data, not decoration. */
export function CashflowChart({ data, hidden }: { data: DailyBalance[]; hidden: boolean }) {
  return (
    <div
      className="cashflow-chart"
      role="img"
      aria-label="กราฟยอดเงินสดสะสมตามวันที่ คำนวณจากยอดเริ่มต้นและรายการที่มี"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={data} margin={{ top: 15, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="cashStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#19b8ab" />
              <stop offset="100%" stopColor="#a37df0" />
            </linearGradient>
            <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#61bfd1" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#9b7aeb" stopOpacity={0.015} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 5" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            minTickGap={35}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            dy={12}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            width={52}
            tickFormatter={(value: number) => (hidden ? "••" : `${Math.round(value / 100000)}k`)}
            domain={[0, "auto"]}
          />
          <Tooltip
            contentStyle={{
              background: "var(--surface)",
              color: "var(--text)",
              border: "1px solid var(--line)",
              borderRadius: 12,
            }}
            formatter={(value) => [money(Number(value), hidden), "ยอดเงินสด"]}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.day ?? ""}
          />
          <Area
            type="monotone"
            dataKey="balance"
            stroke="url(#cashStroke)"
            strokeWidth={3}
            fill="url(#cashFill)"
            isAnimationActive={false}
            activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 3 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Compare actual income and consumption for six months, including empty periods. */
export function HistoryChart({
  transactions,
  month,
  hidden,
}: {
  transactions: Transaction[];
  month: string;
  hidden: boolean;
}) {
  const data = monthlyHistory(transactions, month);
  return (
    <div
      className="history-chart"
      role="img"
      aria-label="เปรียบเทียบเงินเข้าและรายจ่ายย้อนหลังหกเดือน"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={data} barGap={5} margin={{ top: 10, left: 0, right: 10, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
          />
          <YAxis
            width={48}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            tickFormatter={(value: number) => (hidden ? "••" : `${value / 100000}k`)}
          />
          <Tooltip
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
              borderRadius: 12,
            }}
            formatter={(value, name) => [
              money(Number(value), hidden),
              name === "income" ? "เงินเข้า" : "ค่าใช้จ่าย",
            ]}
          />
          <Bar
            dataKey="income"
            fill="#50c0b4"
            radius={[5, 5, 0, 0]}
            maxBarSize={30}
            isAnimationActive={false}
          />
          <Bar
            dataKey="expenses"
            fill="#ac8ae9"
            radius={[5, 5, 0, 0]}
            maxBarSize={30}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Render category proportions alongside the textual breakdown supplied by the page. */
export function CategoryChart({ transactions }: { transactions: Transaction[] }) {
  const data = categoryTotals(transactions);
  return (
    <div className="category-chart" role="img" aria-label="สัดส่วนรายจ่ายตามหมวด">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="amount"
            nameKey="label"
            innerRadius={70}
            outerRadius={96}
            paddingAngle={4}
            cornerRadius={5}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((item) => (
              <Cell key={item.id} fill={item.color} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

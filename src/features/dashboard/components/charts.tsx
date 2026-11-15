"use client";
import { tr } from "@/lib/i18n";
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
import { money, monthLabel, chartDate } from "@/lib/format";
import { DAY_AXIS_KEY, MONTH_AXIS_KEY } from "@/lib/chart-axis";
import { useCategories } from "@/features/finance/components/category-provider";
import { categoryTotals, yearlyCashflowHistory } from "@/features/finance/services/calculations";
import type { DailyBalance, Transaction } from "@/features/finance/types";
/** Plot the derived running cash balance; gradients encode data, not decoration. */
export function CashflowChart({ data, hidden }: { data: DailyBalance[]; hidden: boolean }) {
  return (
    <div
      className="cashflow-chart"
      role="img"
      aria-label={tr("กราฟยอดเงินสดสะสมตามวันที่ คำนวณจากยอดเริ่มต้นและรายการที่มี")}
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
            dataKey={DAY_AXIS_KEY}
            allowDuplicatedCategory={false}
            tickFormatter={(day) =>
              chartDate(String(day), data[0]?.day.slice(0, 4) !== data.at(-1)?.day.slice(0, 4))
            }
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
            formatter={(value) => [money(Number(value), hidden), tr("ยอดเงินสด")]}
            labelFormatter={(day) => (day ? chartDate(String(day)) : "")}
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
/** Compare January–December for the selected report year. */
export function HistoryChart({
  transactions,
  hidden,
  year,
  selectedMonth,
  onMonthSelect,
}: {
  transactions: Transaction[];
  hidden: boolean;
  year: string;
  selectedMonth?: string;
  onMonthSelect?: (month: string) => void;
}) {
  const data = yearlyCashflowHistory(transactions, year);
  const selectBar = (item: unknown) => {
    const raw = item as {
      month?: string;
      payload?: {
        month?: string;
      };
    };
    const month = raw?.month ?? raw?.payload?.month;
    if (month && /^\d{4}-\d{2}$/.test(month)) onMonthSelect?.(month);
  };
  return (
    <>
      <div
        className="history-scroll"
        tabIndex={0}
        aria-label={tr("กราฟมกราคมถึงธันวาคม เลื่อนแนวนอนบนหน้าจอเล็ก")}
      >
        <div
          className="history-chart"
          style={{ minWidth: 660 }}
          role="img"
          aria-label={tr(`เปรียบเทียบเงินเข้าและเงินออกทุกเดือน รวม ${data.length} เดือน`)}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={data} barGap={5} margin={{ top: 10, left: 0, right: 10, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
              <XAxis
                dataKey={MONTH_AXIS_KEY}
                allowDuplicatedCategory={false}
                tickFormatter={(month) =>
                  data.find((row) => row.month === month)?.label ?? String(month)
                }
                interval={0}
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
                cursor={{ fill: "var(--chart-hover)" }}
                contentStyle={{
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                  borderRadius: 12,
                }}
                formatter={(value, name) => [
                  money(Number(value), hidden),
                  name === "externalIn" ? tr("เงินเข้า") : tr("เงินออก"),
                ]}
                labelFormatter={(month) => (month ? monthLabel(String(month)) : "")}
              />
              <Bar
                dataKey="externalIn"
                fill="var(--green)"
                onClick={selectBar}
                cursor={onMonthSelect ? "pointer" : undefined}
                radius={[5, 5, 0, 0]}
                maxBarSize={30}
                isAnimationActive={false}
              >
                {tr(
                  data.map((row) => (
                    <Cell
                      key={row.month}
                      fillOpacity={!selectedMonth || selectedMonth === row.month ? 1 : 0.3}
                    />
                  )),
                )}
              </Bar>
              <Bar
                dataKey="externalOut"
                fill="var(--red)"
                onClick={selectBar}
                cursor={onMonthSelect ? "pointer" : undefined}
                radius={[5, 5, 0, 0]}
                maxBarSize={30}
                isAnimationActive={false}
              >
                {tr(
                  data.map((row) => (
                    <Cell
                      key={row.month}
                      fillOpacity={!selectedMonth || selectedMonth === row.month ? 1 : 0.3}
                    />
                  )),
                )}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {tr(
        onMonthSelect && (
          <div className="chart-month-picker" aria-label={tr("เลือกเดือนจากกราฟ")}>
            {tr(
              data.map((row) => (
                <button
                  key={row.month}
                  aria-pressed={selectedMonth === row.month}
                  onClick={() => onMonthSelect(row.month)}
                >
                  {tr(row.label)}
                </button>
              )),
            )}
          </div>
        ),
      )}
      <details className="history-numbers">
        <summary>
          {tr("ดูตัวเลขทุกเดือน (")}
          {tr(data.length)}
          {tr(" เดือน)")}
        </summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{tr("เดือน")}</th>
                <th>{tr("เงินเข้า")}</th>
                <th>{tr("เงินออก")}</th>
                <th>{tr("เงินเหลือสุทธิ")}</th>
              </tr>
            </thead>
            <tbody>
              {tr(
                data.map((row) => (
                  <tr key={row.month}>
                    <th>
                      {tr(monthLabel(row.month))}
                      {tr(!row.hasData && <small>{tr("ไม่มีรายการในระบบ")}</small>)}
                    </th>
                    <td className="positive">{tr(money(row.externalIn, hidden, true))}</td>
                    <td className="negative">{tr(money(row.externalOut, hidden, true))}</td>
                    <td className="remaining">{tr(money(row.externalNet, hidden, true))}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
/** Render category proportions alongside the textual breakdown supplied by the page. */
export function CategoryChart({ transactions }: { transactions: Transaction[] }) {
  const categories = useCategories();
  const data = categoryTotals(transactions, categories);
  return (
    <div className="category-chart" role="img" aria-label={tr("สัดส่วนรายจ่ายตามหมวด")}>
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
            {tr(data.map((item) => <Cell key={item.id} fill={item.color} />))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

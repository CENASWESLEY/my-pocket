"use client";
import { useState, type CSSProperties, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
} from "recharts";
import { money, monthLabel, chartDate } from "@/lib/format";
import { tr, uiLocale } from "@/lib/i18n";
import type { AnalyticsInsights, CashDirection, InsightFilter } from "../services/insights";
import { weekday } from "../services/insights";

const tooltipStyle = {
  background: "var(--surface)",
  color: "var(--text)",
  border: "1px solid var(--line)",
  borderRadius: 10,
};
const weekLabels = () =>
  Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(uiLocale(), { weekday: "short", timeZone: "UTC" }).format(
      new Date(Date.UTC(2026, 0, 5 + i)),
    ),
  );
const compact = (n: number, hidden: boolean) =>
  hidden
    ? "•••"
    : new Intl.NumberFormat(uiLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(
        n / 100,
      );
function Panel({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="panel insight-panel">
      <div className="panel-heading">
        <div>
          <h2>{tr(title)}</h2>
          <p>{tr(description)}</p>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
function Empty() {
  return <p className="insight-empty">{tr("ไม่มีรายการในช่วงที่เลือก")}</p>;
}

export function InsightCharts({
  data,
  hidden,
  onFilter,
  onMonthSelect,
}: {
  data: AnalyticsInsights;
  hidden: boolean;
  onFilter: (filter: InsightFilter) => void;
  onMonthSelect: (month: string) => void;
}) {
  const [view, setView] = useState<"all" | "composition" | "trends" | "behavior">("all");
  const [pieStyle, setPieStyle] = useState<"donut" | "pie">("donut");
  const show = (key: typeof view) => view === "all" || view === key;
  const timeline = data.report.timeline.map((r) => ({
    ...r,
    incoming: r.count ? r.incoming : null,
    outgoing: r.count ? r.outgoing : null,
  }));
  const tick = (key: string) => data.report.timeline.find((r) => r.key === key)?.label ?? key;
  const label = (key: string) => (key.length === 10 ? chartDate(key) : monthLabel(key));
  const selectedPoint = (state: { activeLabel?: unknown }) => {
    const key = String(state.activeLabel ?? "");
    if (/^\d{4}-\d{2}$/.test(key)) onMonthSelect(key);
  };
  return (
    <div className="insight-workspace">
      <div className="insight-view-controls">
        <div className="segmented" aria-label={tr("มุมมองกราฟวิเคราะห์")}>
          {(
            [
              ["all", "ทุกมุมมอง"],
              ["composition", "สัดส่วน"],
              ["trends", "แนวโน้ม"],
              ["behavior", "พฤติกรรม"],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              aria-pressed={view === id}
              className={view === id ? "active" : ""}
              onClick={() => setView(id)}
            >
              {tr(name)}
            </button>
          ))}
        </div>
        <p>{tr("กราฟทั้งหมดอิงช่วงเวลาที่เลือกด้านบน")}</p>
      </div>
      {show("composition") && (
        <>
          <div className="insight-pie-controls">
            <span>{tr("กดส่วนของกราฟหรือชื่อหมวดเพื่อดูรายการ")}</span>
            <div className="segmented" aria-label={tr("รูปแบบกราฟสัดส่วน")}>
              <button className={pieStyle === "donut" ? "active" : ""} aria-pressed={pieStyle === "donut"} onClick={() => setPieStyle("donut")}>
                {tr("โดนัท")}
              </button>
              <button className={pieStyle === "pie" ? "active" : ""} aria-pressed={pieStyle === "pie"} onClick={() => setPieStyle("pie")}>
                {tr("วงกลม")}
              </button>
            </div>
          </div>
          <div className="insight-grid">
            <Composition
              direction="in"
              groups={data.incoming}
              hidden={hidden}
              donut={pieStyle === "donut"}
              onFilter={onFilter}
            />
            <Composition
              direction="out"
              groups={data.outgoing}
              hidden={hidden}
              donut={pieStyle === "donut"}
              onFilter={onFilter}
            />
          </div>
        </>
      )}
      {show("trends") && (
        <div className="insight-grid">
          <Panel
            title="แนวโน้มเงินเข้าและเงินออก"
            description={
              data.report.period.mode === "month"
                ? "ยอดรายวันในเดือนที่เลือก ไม่รวมโอนภายใน"
                : "ยอดรายเดือนตามช่วงที่เลือก กดจุดหรือชื่อเดือนเพื่อดูรายละเอียด"
            }
          >
            {!timeline.length ? (
              <Empty />
            ) : (
              <>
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
                <div
                  className="insight-plot"
                  role="img"
                  aria-label={tr("กราฟเส้นเงินเข้าและเงินออกตามช่วงที่เลือก")}
                >
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <LineChart
                      data={timeline}
                      margin={{ top: 12, right: 14, left: 0, bottom: 8 }}
                      onClick={selectedPoint}
                    >
                      <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
                      <XAxis
                        dataKey="key"
                        tickFormatter={tick}
                        minTickGap={28}
                        tick={{ fill: "var(--muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        width={48}
                        tickFormatter={(n) => compact(n, hidden)}
                        tick={{ fill: "var(--muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        labelFormatter={(key) => label(String(key))}
                        formatter={(value, name) => [
                          money(Number(value), hidden, true),
                          name === "incoming" ? tr("เงินเข้า") : tr("เงินออก"),
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="incoming"
                        stroke="var(--green)"
                        strokeWidth={2.5}
                        dot={timeline.length <= 24}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="outgoing"
                        stroke="var(--red)"
                        strokeWidth={2.5}
                        dot={timeline.length <= 24}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                {data.report.period.mode !== "month" && (
                  <div className="insight-month-links" aria-label={tr("เลือกเดือนจากแนวโน้ม")}>
                    {data.report.timeline
                      .filter((r) => r.count > 0)
                      .map((r) => (
                        <button
                          key={r.key}
                          className="text-button"
                          onClick={() => onMonthSelect(r.key)}
                        >
                          {r.label}
                        </button>
                      ))}
                  </div>
                )}
              </>
            )}
            <p className="footnote">
              {tr("ช่วงที่ไม่มีข้อมูลแสดงเป็นช่องว่าง ไม่ได้แปลว่าไม่มีการใช้จ่าย")}
            </p>
          </Panel>
          <Panel
            title="เงินเหลือสะสมในช่วง"
            description="เงินเข้าภายนอกลบเงินออกภายนอกสะสม ไม่ใช่ยอดคงเหลือธนาคาร"
          >
            <strong className="insight-net">
              {money(data.report.flows.externalNet, hidden, true)}
            </strong>
            {!timeline.length ? (
              <Empty />
            ) : (
              <div
                className="insight-plot"
                role="img"
                aria-label={tr("กราฟพื้นที่เงินเหลือสะสมในช่วง")}
              >
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart
                    data={data.report.timeline}
                    margin={{ top: 12, right: 14, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
                    <XAxis
                      dataKey="key"
                      tickFormatter={tick}
                      minTickGap={28}
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      width={48}
                      tickFormatter={(n) => compact(n, hidden)}
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ReferenceLine y={0} stroke="var(--muted)" />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelFormatter={(key) => label(String(key))}
                      formatter={(value) => [
                        money(Number(value), hidden, true),
                        tr("เงินเหลือสะสมในช่วง"),
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulativeNet"
                      stroke="var(--balance)"
                      fill="var(--balance)"
                      fillOpacity={0.12}
                      strokeWidth={2.5}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="footnote">
              {tr("สะสมต่อเนื่องภายในช่วงที่เลือก รวมข้ามปีเมื่อเลือกทั้งหมด")}
            </p>
          </Panel>
        </div>
      )}
      {show("behavior") && (
        <div className="insight-grid">
          <Panel
            title="แผนที่สัดส่วนค่าใช้จ่าย"
            description="พื้นที่แต่ละช่องแทนค่าใช้จ่ายของหมวดและรายการเสริม นับแต่ละรายการครั้งเดียว"
          >
            {!data.leaves.length ? (
              <Empty />
            ) : (
              <>
                <div
                  className="insight-plot"
                  role="img"
                  aria-label={tr("Treemap ค่าใช้จ่ายตามหมวดและรายการเสริม")}
                >
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <Treemap
                      data={data.leaves}
                      dataKey="amount"
                      nameKey="name"
                      nodeGap={4}
                      isAnimationActive={false}
                      content={(props) => {
                        if (props.depth !== 1) return <g />;
                        const row = data.leaves.find((r) => r.id === props.id);
                        if (!row) return <g />;
                        const limit = Math.max(1, Math.floor((props.width - 18) / 8));
                        const segments = [
                          ...new Intl.Segmenter(uiLocale(), { granularity: "grapheme" }).segment(
                            row.name,
                          ),
                        ].map((s) => s.segment);
                        return (
                          <g
                            onClick={() =>
                              onFilter({
                                direction: "out",
                                categoryId: row.id,
                                exactCategory: true,
                                expensesOnly: true,
                              })
                            }
                            style={{ cursor: "pointer" }}
                          >
                            <title>
                              {row.path} {money(row.amount, hidden, true)}
                            </title>
                            <rect
                              x={props.x}
                              y={props.y}
                              width={props.width}
                              height={props.height}
                              rx={5}
                              fill={row.color}
                              fillOpacity={0.22}
                              stroke={row.color}
                              strokeOpacity={0.45}
                            />
                            {props.width > 75 && props.height > 42 && (
                              <>
                                <text
                                  x={props.x + 10}
                                  y={props.y + 22}
                                  fill="var(--text)"
                                  fontSize={12}
                                >
                                  {segments.length > limit
                                    ? segments.slice(0, limit).join("") + "…"
                                    : row.name}
                                </text>
                                {props.height > 62 && (
                                  <text
                                    x={props.x + 10}
                                    y={props.y + 43}
                                    fill="var(--text)"
                                    fontSize={11}
                                  >
                                    {((row.amount / data.report.summary.expenses) * 100).toFixed(1)}
                                    %
                                  </text>
                                )}
                              </>
                            )}
                          </g>
                        );
                      }}
                    />
                  </ResponsiveContainer>
                </div>
                <div className="insight-leaf-links">
                  {data.leaves.map((row) => (
                    <button
                      key={row.id}
                      className="text-button"
                      onClick={() =>
                        onFilter({
                          direction: "out",
                          categoryId: row.id,
                          exactCategory: true,
                          expensesOnly: true,
                        })
                      }
                    >
                      <i style={{ background: row.color }} />
                      {row.path}
                      <strong>{money(row.amount, hidden, true)}</strong>
                    </button>
                  ))}
                </div>
              </>
            )}
          </Panel>
          <Panel
            title="ใช้จ่ายวันไหนมากที่สุด"
            description={
              data.report.period.mode === "month"
                ? "ปฏิทินค่าใช้จ่ายรายวัน กดวันที่เพื่อดูรายการ"
                : "สีเข้มขึ้นเมื่อยอดค่าใช้จ่ายสูงขึ้น กดช่องเพื่อดูเดือนและวันในสัปดาห์นั้น"
            }
          >
            <ExpenseHeatmap data={data} hidden={hidden} onFilter={onFilter} />
            <p className="insight-day-average">
              {tr("เฉลี่ยต่อวันที่มีบันทึกค่าใช้จ่าย")}{" "}
              <strong>{money(data.averagePerRecordedExpenseDay, hidden, true)}</strong>
            </p>
            <p className="footnote">
              {tr(
                "รวมเฉพาะค่าใช้จ่าย ไม่รวมลงทุนหรือโอนภายใน วันที่ว่างหมายถึงไม่มีรายการที่บันทึก",
              )}
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}

function Composition({
  direction,
  groups,
  hidden,
  donut,
  onFilter,
}: {
  direction: CashDirection;
  groups: AnalyticsInsights["incoming"];
  hidden: boolean;
  donut: boolean;
  onFilter: (filter: InsightFilter) => void;
}) {
  const total = groups.reduce((sum, g) => sum + g.amount, 0);
  return (
    <Panel
      title={direction === "in" ? "สัดส่วนเงินเข้า" : "สัดส่วนเงินออก"}
      description={
        direction === "in"
          ? "รายรับ เงินคืน และเงินเข้าที่ยังรอจัดหมวด ไม่รวมโอนภายใน"
          : "รวมค่าใช้จ่าย เงินลงทุน และเงินออกรอจัดหมวด ไม่รวมโอนภายใน"
      }
    >
      {!groups.length ? (
        <Empty />
      ) : (
        <>
          <div className="insight-donut">
            <div
              className="insight-pie-plot"
              role="img"
              aria-label={tr(direction === "in" ? "กราฟสัดส่วนเงินเข้า" : "กราฟสัดส่วนเงินออก")}
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={groups}
                    dataKey="amount"
                    nameKey="name"
                    innerRadius={donut ? 66 : 0}
                    outerRadius={96}
                    paddingAngle={groups.length > 1 ? 2 : 0}
                    stroke="var(--surface)"
                    isAnimationActive={false}
                    onClick={(_, index) => onFilter({ direction, categoryId: groups[index].id })}
                  >
                    {groups.map((g) => (
                      <Cell key={g.id} fill={g.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value, name) => [money(Number(value), hidden, true), String(name)]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            {donut && (
              <div className="insight-donut-center">
                <small>{tr("รวม")}</small>
                <strong>{money(total, hidden)}</strong>
              </div>
            )}
          </div>
          <div className="insight-composition-list">
            {groups.map((g) => (
              <button key={g.id} onClick={() => onFilter({ direction, categoryId: g.id })}>
                <i style={{ background: g.color }} />
                <span>
                  {g.name}
                  <small>
                    {g.records.length} {tr("รายการ")}
                  </small>
                </span>
                <span className={direction === "in" ? "positive" : "negative"}>
                  {money(g.amount, hidden, true)}
                  <small>{((g.amount / total) * 100).toFixed(1)}%</small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}

function ExpenseHeatmap({
  data,
  hidden,
  onFilter,
}: {
  data: AnalyticsInsights;
  hidden: boolean;
  onFilter: (filter: InsightFilter) => void;
}) {
  if (!data.report.summary.expenses) return <Empty />;
  const weekdays = weekLabels();
  const style = (amount: number, max: number): CSSProperties => ({
    background: amount
      ? `color-mix(in srgb, var(--red) ${15 + (30 * amount) / Math.max(max, 1)}%, var(--surface-soft))`
      : "var(--surface-soft)",
  });
  if (data.report.period.mode === "month") {
    const max = Math.max(...data.expenseDays.map((d) => d.amount), 1);
    return (
      <div className="insight-calendar" aria-label={tr("ปฏิทินค่าใช้จ่าย")}>
        {weekdays.map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length: weekday(`${data.report.period.month}-01`) }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {data.report.timeline.map((r) => {
          const day = data.expenseDays.find((d) => d.day === r.key);
          return (
            <button
              key={r.key}
              disabled={!day}
              style={style(day?.amount ?? 0, max)}
              aria-label={`${chartDate(r.key)} ${money(day?.amount ?? 0, hidden, true)} ${day?.count ?? 0} ${tr("รายการ")}`}
              onClick={() => onFilter({ direction: "out", day: r.key, expensesOnly: true })}
            >
              <span>{Number(r.key.slice(8))}</span>
              <small>{day ? `${day.count} ${tr("รายการ")}` : "—"}</small>
            </button>
          );
        })}
      </div>
    );
  }
  const max = Math.max(...data.heatmap.map((c) => c.amount), 1);
  const monthText = (month: string) =>
    new Intl.DateTimeFormat(uiLocale(), {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    }).format(new Date(`${month}-01T12:00:00Z`));
  return (
    <div
      className="insight-heat-scroll"
      tabIndex={0}
      aria-label={tr("ตารางความเข้มค่าใช้จ่าย เลื่อนเพื่อดูทุกเดือน")}
    >
      <div
        className="insight-heat-grid"
        style={{ gridTemplateColumns: `52px repeat(${data.months.length}, minmax(54px, 1fr))` }}
      >
        <span />
        {data.months.map((m) => (
          <small key={m}>{monthText(m)}</small>
        ))}
        {weekdays.map((day, index) => (
          <div className="insight-heat-row" key={day}>
            <small>{day}</small>
            {data.months.map((month) => {
              const cell = data.heatmap.find((c) => c.month === month && c.weekday === index)!;
              return (
                <button
                  key={month}
                  style={style(cell.amount, max)}
                  disabled={!cell.count}
                  title={`${monthLabel(month)} · ${day} · ${money(cell.amount, hidden, true)}`}
                  aria-label={`${monthLabel(month)} ${day} ${money(cell.amount, hidden, true)} ${cell.count} ${tr("รายการ")}`}
                  onClick={() =>
                    onFilter({ direction: "out", month, weekday: index, expensesOnly: true })
                  }
                >
                  {cell.count || "—"}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

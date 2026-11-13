"use client";
import { tr, uiLocale } from "@/lib/i18n";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InvestmentLedger } from "../types";
import { portfolioTimeline } from "../services/ledger";
import { DualAmount } from "./dual-amount";
/** Plot cash and portfolio accounting at transaction dates using only then-known execution prices. */
export function PortfolioChart({
  ledger,
  currency,
  hidden,
}: {
  ledger: InvestmentLedger;
  currency: string;
  hidden: boolean;
}) {
  const [view, setView] = useState<"value" | "cash" | "profit" | "capital" | "realized">(
    "realized",
  );
  const nativeData = useMemo(() => portfolioTimeline(ledger, currency), [ledger, currency]);
  const multiplier = currency === "USD" && ledger.referenceFx ? ledger.referenceFx.usdThb : 1;
  const displayCurrency = currency === "USD" && ledger.referenceFx ? "THB" : currency;
  const data = nativeData.map((p) => ({
    ...p,
    value: p.value * multiplier,
    cash: p.cash * multiplier,
    profit: p.profit * multiplier,
    capital: p.capital * multiplier,
    realized: p.realized * multiplier,
  }));
  const labels = {
    realized: tr("กำไรที่ขายแล้วสะสม"),
    value: tr("มูลค่าพอร์ตตามรายการ"),
    cash: tr("เงินสดสะสม"),
    profit: tr("กำไรสะสม"),
    capital: tr("เงินเติมพอร์ตสุทธิ"),
  };
  const format = (v: number) =>
    hidden
      ? "••••"
      : new Intl.NumberFormat(uiLocale(), {
          style: "currency",
          currency: displayCurrency,
          maximumFractionDigits: 2,
        }).format(v);
  return (
    <section className="panel portfolio-chart-panel">
      <div className="panel-heading">
        <div>
          <h2>{tr("กระแสเงินสดและมูลค่าพอร์ต")}</h2>
          <p>
            {tr("แสดงตามวันที่มีรายการ \u00B7 ")}
            {tr(displayCurrency)}
          </p>
        </div>
        <div className="chart-view-options" aria-label={tr("มุมมองกราฟพอร์ต")}>
          {tr(
            (Object.keys(labels) as Array<keyof typeof labels>).map((id) => (
              <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
                {tr(labels[id])}
              </button>
            )),
          )}
        </div>
      </div>
      {tr(
        data.length ? (
          <>
            <div className="chart-total">
              <strong className="remaining">
                <DualAmount value={nativeData.at(-1)![view]} currency={currency} hidden={hidden} />
              </strong>
              <span>{tr(labels[view])}</span>
            </div>
            <div
              className="portfolio-chart-canvas"
              role="img"
              aria-label={tr(`กราฟ${labels[view]}`)}
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={data} margin={{ top: 16, right: 12, left: 0, bottom: 8 }}>
                  <defs>
                    <linearGradient id="portfolioOrange" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 6" />
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--muted)", fontSize: 10 }}
                    minTickGap={45}
                  />
                  <YAxis
                    width={70}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--muted)", fontSize: 11 }}
                    tickFormatter={(v) =>
                      hidden
                        ? "••"
                        : new Intl.NumberFormat("en-US", { notation: "compact" }).format(Number(v))
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--surface)",
                      border: "1px solid var(--line)",
                      color: "var(--text)",
                      borderRadius: 12,
                    }}
                    formatter={(v) => [format(Number(v)), labels[view]]}
                  />
                  <Area
                    type="linear"
                    dataKey={view}
                    stroke="var(--accent)"
                    fill="url(#portfolioOrange)"
                    strokeWidth={2.5}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="footnote">
              {tr("แปลงแสดงทั้งกราฟด้วยเรตอ้างอิงเดียว ไม่ใช่กำไร FX ย้อนหลัง")}
              {" · "}
              {tr(
                "อิงราคาซื้อขายและราคาที่บันทึกไว้ ณ วันนั้น ไม่มีราคาตลาดย้อนหลังรายวันหรือ FX \u00B7 เงินฝากและถอนเป็นเงินทุน ไม่ใช่กำไร",
              )}
            </p>
          </>
        ) : (
          <div className="empty-state">{tr("นำเข้าหรือบันทึกการลงทุนเพื่อเริ่มดูกราฟ")}</div>
        ),
      )}
    </section>
  );
}

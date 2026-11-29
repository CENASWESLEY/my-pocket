import type { Category } from "@/features/finance/types";
import { getCategory, KIND_LABELS } from "@/features/finance/config";
import { categoryPath } from "@/features/finance/services/categories";
import { cashDelta } from "@/features/finance/services/calculations";
import { money } from "@/lib/format";
import { tr, uiLocale } from "@/lib/i18n";
import type { AnalyticsReport } from "./report";

const W = 595.28,
  H = 841.89,
  M = 40,
  RIGHT = W - M,
  WIDTH = W - M * 2;
const ink = "#20242b",
  muted = "#606875",
  green = "#14856d",
  red = "#c74459";

/** Browser canvas shapes Thai with the app's local fonts; pages are embedded without a server upload. */
export async function exportAnalyticsPdf(
  report: AnalyticsReport,
  catalog: readonly Category[],
  options: { includeTransactions: boolean; hidden: boolean },
) {
  await Promise.all([
    document.fonts.load('400 12px "Noto Sans Thai"'),
    document.fonts.load('700 12px "Noto Sans Thai"'),
  ]);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  pdf.setProperties({
    title: `MarkPocket - ${report.label}`,
    subject: "Personal cashflow analytics",
    creator: "MarkPocket",
  });
  let canvas!: HTMLCanvasElement,
    ctx!: CanvasRenderingContext2D,
    y = 0,
    page = 0;
  const generated = new Intl.DateTimeFormat(uiLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  const amount = (n: number) => money(n, options.hidden, true);
  function font(size = 10, bold = false) {
    ctx.font = `${bold ? 700 : 400} ${size}px "Noto Sans Thai", sans-serif`;
  }
  function lines(value: string, width: number, size: number, bold: boolean) {
    font(size, bold);
    const out: string[] = [];
    for (const paragraph of String(value).split("\n")) {
      let current = "";
      for (const { segment } of new Intl.Segmenter(uiLocale(), { granularity: "word" }).segment(
        paragraph,
      )) {
        if (ctx.measureText(current + segment).width <= width) {
          current += segment;
          continue;
        }
        if (current) {
          out.push(current.trimEnd());
          current = "";
        }
        for (const { segment: char } of new Intl.Segmenter(uiLocale(), {
          granularity: "grapheme",
        }).segment(segment)) {
          if (current && ctx.measureText(current + char).width > width) {
            out.push(current);
            current = "";
          }
          current += char;
        }
      }
      out.push(current.trimEnd());
    }
    return out;
  }
  function text(
    value: string,
    x: number,
    top: number,
    size = 10,
    color = ink,
    width = WIDTH,
    bold = false,
    align: CanvasTextAlign = "left",
  ) {
    const rows = lines(value, width, size, bold);
    font(size, bold);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    rows.forEach((row, i) => ctx.fillText(row, x, top + i * size * 1.55));
    return rows.length * size * 1.55;
  }
  function line(x: number, top: number, end: number, color = "#e0e4e8") {
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(end, top);
    ctx.stroke();
  }
  function brand(top: number, size: number) {
    ctx.font = `700 ${size}px sans-serif`;
    ctx.fillStyle = ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("MarkPocket", M, top);
  }
  function finish() {
    line(M, H - 40, RIGHT);
    brand(H - 30, 8);
    text(`${tr("หน้า")} ${page}`, RIGHT, H - 30, 8, muted, 100, false, "right");
    if (page > 1) pdf.addPage();
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, W, H, undefined, "FAST");
    canvas.width = 0;
    canvas.height = 0;
  }
  function begin(title: string) {
    page++;
    canvas = document.createElement("canvas");
    canvas.width = Math.ceil(W * 2);
    canvas.height = Math.ceil(H * 2);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    ctx = context;
    ctx.scale(2, 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    brand(30, 17);
    text(report.label, RIGHT, 34, 10, muted, 300, false, "right");
    line(M, 62, RIGHT);
    y = 78 + text(title, M, 78, 19, ink, WIDTH, true) + 10;
  }
  function ensure(height: number, title: string) {
    if (y + height > H - 58) {
      finish();
      begin(title);
    }
  }
  function note(value: string) {
    y += text(value, M, y, 9, muted) + 12;
  }
  function curve(
    data: number[],
    top: number,
    height: number,
    color: string,
    range: [number, number],
  ) {
    const left = M + 42,
      width = WIDTH - 50;
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    data.forEach((value, i) => {
      const x = left + (data.length > 1 ? i / (data.length - 1) : 0.5) * width;
      const py = top + height - ((value - range[0]) / (range[1] - range[0])) * height;
      if (i === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
      if (data.length === 1) {
        ctx.moveTo(x - 2, py);
        ctx.lineTo(x + 2, py);
      }
    });
    ctx.stroke();
  }
  function chart(title: string, cumulative: boolean) {
    const height = 136,
      top = y + 42,
      rows = report.timeline;
    text(title, M, y, 12, ink, WIDTH, true);
    text(tr(cumulative ? "เงินเหลือสะสมในช่วงที่เลือก" : "เงินเข้า"), M, y + 22, 8, green);
    if (!cumulative) text(tr("เงินออก"), M + 85, y + 22, 8, red);
    const data = cumulative
      ? rows.map((r) => r.cumulativeNet)
      : rows.flatMap((r) => [r.incoming, r.outgoing]);
    const low = Math.min(0, ...data),
      high = Math.max(...data, low === 0 && data.every((n) => n === 0) ? 100 : 0),
      span = high - low;
    for (let i = 0; i <= 4; i++) {
      const level = high - (span * i) / 4,
        py = top + (height * i) / 4;
      line(M + 42, py, RIGHT);
      text(
        options.hidden
          ? "•••"
          : new Intl.NumberFormat(uiLocale(), {
              notation: "compact",
              maximumFractionDigits: 1,
            }).format(level / 100),
        M + 34,
        py - 4,
        7,
        muted,
        45,
        false,
        "right",
      );
    }
    curve(
      rows.map((r) => (cumulative ? r.cumulativeNet : r.incoming)),
      top,
      height,
      green,
      [low, high],
    );
    if (!cumulative)
      curve(
        rows.map((r) => r.outgoing),
        top,
        height,
        red,
        [low, high],
      );
    const step = Math.max(1, Math.ceil(rows.length / 7));
    rows.forEach((r, i) => {
      if (i % step && i !== rows.length - 1) return;
      const x = M + 42 + (rows.length > 1 ? i / (rows.length - 1) : 0.5) * (WIDTH - 50);
      text(
        r.label,
        x,
        top + height + 7,
        7,
        muted,
        65,
        false,
        i === rows.length - 1 ? "right" : "center",
      );
    });
    y = top + height + 38;
  }
  begin(tr("รายงานวิเคราะห์การเงิน"));
  note(`${tr("สร้างเมื่อ")} ${generated} · ${report.transactions.length} ${tr("รายการ")}`);
  note(`${tr("ข้อมูลที่มีในช่วง")}: ${report.start ?? "-"} ${tr("ถึง")} ${report.end ?? "-"}`);
  const metrics = [
    [tr("เงินเข้า · ไม่รวมโอนภายใน"), report.flows.externalIn, green],
    [tr("เงินออก · ไม่รวมโอนภายใน"), report.flows.externalOut, red],
    [tr("เงินเหลือในช่วงนี้"), report.flows.externalNet, ink],
    [tr("ค่าใช้จ่าย"), report.summary.expenses, ink],
    [tr("เงินลงทุน"), report.summary.investment, ink],
    [tr("เงินออกรอจัดหมวด"), report.summary.unclassifiedOut, ink],
  ] as const;
  const col = WIDTH / 3;
  metrics.forEach(([label, value, color], i) => {
    const x = M + (i % 3) * col,
      top = y + Math.floor(i / 3) * 65;
    text(label, x, top, 8, muted, col - 10);
    text(amount(value), x, top + 20, options.hidden ? 16 : 13, color, col - 10, true);
  });
  y += 138;
  chart(
    tr(report.period.mode === "month" ? "เงินเข้าออกแต่ละวัน" : "เงินเข้าออกแต่ละเดือน"),
    false,
  );
  chart(tr("เงินเหลือสะสมในช่วง"), true);
  note(tr("เงินเหลือ = เงินเข้าภายนอก - เงินออกภายนอก ไม่ใช่ยอดคงเหลือธนาคาร"));
  note(tr("ช่วงที่ไม่มีข้อมูลไม่ยืนยันว่าไม่มีรายรับหรือรายจ่าย"));
  finish();

  begin(tr("ค่าใช้จ่ายตามหมวดหมู่"));
  note(tr("ยอดหมวดหลักรวมรายการเสริมแล้ว ไม่นับซ้ำ"));
  note(
    `${tr("โอนภายในที่ไม่นับในกราฟ")}: ${report.flows.internalCount} ${tr("รายการ")} · ${tr("รอตรวจทาน")}: ${report.summary.pending}`,
  );
  const topExpenses = report.expenses.slice(0, 8),
    max = Math.max(1, ...topExpenses.map((c) => c.amount));
  for (const category of topExpenses) {
    const labelHeight = text(category.label, M, y, 9, ink, WIDTH - 130);
    text(amount(category.amount), RIGHT, y, 9, ink, 125, true, "right");
    y += Math.max(15, labelHeight) + 5;
    ctx.fillStyle = "#f0f2f4";
    ctx.fillRect(M, y, WIDTH, 7);
    ctx.fillStyle = category.color;
    ctx.fillRect(M, y, (WIDTH * category.amount) / max, 7);
    y += 14;
  }
  if (!report.expenses.length) note(tr("ยังไม่มีรายจ่ายในช่วงนี้"));
  y += 6;
  for (const category of report.expenses) {
    const height = Math.max(20, lines(category.label, WIDTH - 160, 10, true).length * 15.5) + 10;
    ensure(height, tr("ค่าใช้จ่ายตามหมวดหมู่"));
    text(category.label, M, y, 10, ink, WIDTH - 160, true);
    text(
      `${amount(category.amount)}  (${report.summary.expenses ? ((category.amount / report.summary.expenses) * 100).toFixed(1) : "0.0"}%)`,
      RIGHT,
      y,
      9,
      ink,
      155,
      false,
      "right",
    );
    y += height;
    for (const child of category.children) {
      const h = Math.max(17, lines(child.label, WIDTH - 165, 9, false).length * 14);
      ensure(h + 7, tr("ค่าใช้จ่ายตามหมวดหมู่"));
      text(child.label, M + 12, y, 9, muted, WIDTH - 165);
      text(amount(child.amount), RIGHT, y, 9, muted, 145, false, "right");
      y += h + 7;
    }
    line(M, y, RIGHT);
    y += 12;
  }
  finish();

  if (options.includeTransactions) {
    begin(tr("รายการประกอบรายงาน"));
    note(tr("รวมรายการในช่วงที่เลือก โอนภายในแสดงแยกประเภทและไม่รวมในกราฟ"));
    for (const transaction of report.transactions) {
      const name =
        transaction.source === "demo" ? tr(transaction.description) : transaction.description;
      const detail = `${categoryPath(getCategory(transaction.categoryId, catalog), catalog)} · ${tr(KIND_LABELS[transaction.kind])}${transaction.note ? " · " + transaction.note : ""}`;
      const titleLines = lines(name, WIDTH - 125, 10, true),
        detailLines = lines(detail, WIDTH - 125, 8, false);
      // Split exceptionally long descriptions and notes across pages without clipping.
      const parts = [
        ...titleLines.map((value) => ({ value, bold: true, size: 10 })),
        ...detailLines.map((value) => ({ value, bold: false, size: 8 })),
      ];
      ensure(58, tr("รายการประกอบรายงาน"));
      text(
        `${transaction.date}${transaction.bank?.time ? " · " + transaction.bank.time : ""}`,
        M,
        y,
        8,
        muted,
      );
      y += 17;
      const delta = cashDelta(transaction);
      text(
        `${options.hidden ? "" : delta < 0 ? "-" : delta > 0 ? "+" : ""}${amount(Math.abs(delta))}`,
        RIGHT,
        y,
        10,
        transaction.kind === "transfer" ? muted : delta < 0 ? red : green,
        115,
        true,
        "right",
      );
      for (const part of parts) {
        ensure(18, tr("รายการประกอบรายงาน"));
        text(part.value, M, y, part.size, part.bold ? ink : muted, WIDTH - 125, part.bold);
        y += part.size * 1.55;
      }
      y += 10;
      line(M, y, RIGHT);
      y += 12;
    }
    finish();
  }
  await pdf.save(
    `markpocket-analysis-${report.period.mode === "all" ? "all" : report.period.mode === "year" ? report.period.month.slice(0, 4) : report.period.month}.pdf`,
    { returnPromise: true },
  );
}

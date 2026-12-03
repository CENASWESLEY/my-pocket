import { assetUrl } from "@/lib/asset-url";
import { validIsoDate } from "@/features/finance/services/csv";
import type { FinanceState } from "@/features/finance/types";
export interface PdfItem {
  str: string;
  x: number;
  y: number;
}
export interface SaveMovement {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  channel: string;
  page: number;
  row: number;
  fileHash: string;
  note: string;
}
export interface SaveStatement {
  fileName: string;
  fileHash: string;
  accountNumber: string;
  periodStart: string;
  periodEnd: string;
  openingBalance: number;
  closingBalance: number;
  debit: number;
  credit: number;
  pages: number;
  rows: number;
}
export interface DimeSaveLedger {
  records: SaveMovement[];
  statements: SaveStatement[];
}
const cash = (s: string) => {
  if (!/^\d[\d,]*\.\d{2}$/.test(s)) throw new Error("รูปแบบจำนวนเงิน KKP ไม่ถูกต้อง");
  const n = Number(s.replaceAll(",", "")) * 100;
  if (!Number.isSafeInteger(Math.round(n))) throw new Error("จำนวนเงินเกินขอบเขต");
  return Math.round(n);
};
const date = (s: string) => {
  const [d, m, y] = s.split("/");
  const v = `${+y > 2400 ? +y - 543 : y}-${m}-${d}`;
  if (!validIsoDate(v)) throw new Error("วันที่ใน KKP ไม่ถูกต้อง");
  return v;
};
export function pdfLines(items: PdfItem[]) {
  const lines: { y: number; items: PdfItem[] }[] = [];
  for (const i of items) {
    if (!i.str.trim()) continue;
    let l = lines.find((l) => Math.abs(l.y - i.y) < 1.5);
    if (!l) {
      l = { y: i.y, items: [] };
      lines.push(l);
    }
    l.items.push(i);
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map((l) => ({ ...l, items: l.items.sort((a, b) => a.x - b.x) }));
}
/** KKP Dime Save THB table parser. Amount columns and every running balance are checked. */
export function parseKkpPages(pages: PdfItem[][], fileName: string, fileHash: string) {
  const text = pages
    .map((p) =>
      pdfLines(p)
        .map((l) => l.items.map((i) => i.str).join(" "))
        .join("\n"),
    )
    .join("\n");
  const period = text.match(/Period\s+(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})/),
    number = text.match(/Account No\.\s+(\d{10})/),
    printed = text.match(/Outstanding Balance\s+([\d,]+\.\d{2})/);
  if (
    !period ||
    !number ||
    !printed ||
    !/Dime!?\s*Save/i.test(text) ||
    !/Currency\s+THB/.test(text) ||
    !text.includes("END OF STATEMENT")
  )
    throw new Error("ไม่ใช่ statement Dime Save THB ที่รองรับ หรือไฟล์ยังไม่ครบ");
  const periodStart = date(period[1]),
    periodEnd = date(period[2]);
  let opening: number | undefined,
    balance = 0,
    lastDate = periodStart,
    current: SaveMovement | undefined;
  const records: SaveMovement[] = [];
  for (let p = 0; p < pages.length; p++) {
    const lines = pdfLines(pages[p]);
    const header = lines.find(
      (l) => l.items.some((i) => i.str === "Debit") && l.items.some((i) => i.str === "Credit"),
    );
    if (!header) throw new Error(`หน้า ${p + 1}: ไม่พบหัวตาราง KKP`);
    const debitX = header.items.find((i) => i.str === "Debit")!.x,
      creditX = header.items.find((i) => i.str === "Credit")!.x,
      balanceX = header.items.find((i) => i.str.includes("Outstanding Balance"))!.x;
    let row = 0;
    for (const line of lines.filter((l) => l.y < header.y && l.y > 80)) {
      const s = line.items.map((i) => i.str).join(" ");
      if (s.includes("END OF STATEMENT")) break;
      const d = s.match(/^(\d{2}\/\d{2}\/\d{4})\s+/);
      if (!d) {
        if (
          /^\d{1,2}\/\d{1,2}\//.test(s) ||
          line.items.some((i) => i.x >= debitX && /^\s*[\d,]+\.\d{2}(?:\s|$)/.test(i.str))
        )
          throw new Error(`หน้า ${p + 1}: มีรายการเงินที่อ่านวันที่ไม่ได้ จึงยังไม่นำเข้า`);
        if (current && line.items.every((i) => i.x < debitX) && line.items.some((i) => i.x > 65))
          current.description += " " + s.trim();
        continue;
      }
      const day = date(d[1]);
      if (day < periodStart || day > periodEnd || day < lastDate)
        throw new Error("วันที่ KKP อยู่นอกช่วงหรือเรียงลำดับผิด");
      lastDate = day;
      const amountAt = (a: number, b: number) =>
        line.items
          .filter((i) => i.x >= a && i.x < b)
          .map((i) => i.str)
          .join(" ")
          .match(/^\s*([\d,]+\.\d{2})(?:\s|$)/)?.[1];
      const amountBalance = amountAt(balanceX, Infinity);
      if (!amountBalance) throw new Error(`หน้า ${p + 1}: อ่านยอดคงเหลือไม่ได้`);
      const closing = cash(amountBalance);
      if (s.includes("ยอดยกมา")) {
        if (opening !== undefined && closing !== balance) throw new Error("ยอดยกมาข้ามหน้าไม่ตรง");
        if (opening === undefined) opening = balance = closing;
        current = undefined;
        continue;
      }
      if (opening === undefined) throw new Error("ไม่พบยอดยกมา KKP");
      const dr = amountAt(debitX, creditX),
        cr = amountAt(creditX, balanceX),
        debit = dr ? cash(dr) : 0,
        credit = cr ? cash(cr) : 0;
      if (debit > 0 === credit > 0 || balance + credit - debit !== closing)
        throw new Error(`หน้า ${p + 1}: ยอดรับจ่ายไม่ตรงกับยอดคงเหลือ`);
      row++;
      const tail = line.items
        .filter((i) => i.x >= balanceX)
        .map((i) => i.str)
        .join(" ")
        .replace(amountBalance, "")
        .trim();
      current = {
        id: `kkp-${fileHash.slice(0, 16)}-${p + 1}-${row}`,
        date: day,
        description: line.items
          .filter((i) => i.x < debitX)
          .map((i) => i.str)
          .join(" ")
          .replace(d[0], "")
          .trim(),
        debit,
        credit,
        balance: closing,
        channel: tail,
        page: p + 1,
        row,
        fileHash,
        note: "",
      };
      records.push(current);
      balance = closing;
    }
  }
  if (opening === undefined || !records.length || balance !== cash(printed[1]))
    throw new Error("ยอดปิด KKP ไม่ตรงหรือไม่พบรายการ จึงยังไม่บันทึก");
  const debit = records.reduce((s, r) => s + r.debit, 0),
    credit = records.reduce((s, r) => s + r.credit, 0);
  if (opening + credit - debit !== balance) throw new Error("ผลรวม KKP ไม่ตรง");
  return {
    records,
    statement: {
      fileName,
      fileHash,
      accountNumber: number[1],
      periodStart,
      periodEnd,
      openingBalance: opening,
      closingBalance: balance,
      debit,
      credit,
      pages: pages.length,
      rows: records.length,
    } satisfies SaveStatement,
  };
}
export async function readKkpPdf(file: File, password: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = assetUrl("/pdf.worker.min.mjs");
  const buffer = await file.arrayBuffer(),
    hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), password, useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages: PdfItem[][] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      pages.push(
        c.items
          .filter((x): x is Extract<typeof x, { str: string }> => "str" in x)
          .map((x) => ({ str: x.str, x: x.transform[4], y: x.transform[5] })),
      );
    }
    return parseKkpPages(pages, file.name, hash);
  } finally {
    await task.destroy();
  }
}
const key = (r: SaveMovement) =>
  JSON.stringify([r.date, r.description, r.debit, r.credit, r.balance, r.channel]);
export function mergeSaveLedger(
  old: DimeSaveLedger | undefined,
  parsed: ReturnType<typeof parseKkpPages>,
): DimeSaveLedger {
  if (old?.statements.some((s) => s.fileHash === parsed.statement.fileHash)) return old;
  if (old?.statements.some((s) => s.accountNumber !== parsed.statement.accountNumber))
    throw new Error("เป็นคนละบัญชี Dime Save จึงยังไม่รวม");
  const counts = new Map<string, number>();
  old?.records.forEach((r) => counts.set(key(r), (counts.get(key(r)) ?? 0) + 1));
  const added = parsed.records.filter((r) => {
    const n = counts.get(key(r)) ?? 0;
    if (n) {
      counts.set(key(r), n - 1);
      return false;
    }
    return true;
  });
  return {
    records: [...(old?.records ?? []), ...added].sort((a, b) => a.date.localeCompare(b.date)),
    statements: [...(old?.statements ?? []), parsed.statement].sort((a, b) =>
      a.periodEnd.localeCompare(b.periodEnd),
    ),
  };
}
export function isDimeSaveLedger(v: unknown): v is DimeSaveLedger {
  if (!v || typeof v !== "object") return false;
  const l = v as DimeSaveLedger,
    safe = (x: unknown) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
  return (
    Array.isArray(l.records) &&
    l.records.length > 0 &&
    Array.isArray(l.statements) &&
    l.statements.length > 0 &&
    l.statements.every(
      (s) =>
        s &&
        typeof s.fileName === "string" &&
        typeof s.fileHash === "string" &&
        /^[a-f0-9]{64}$/.test(s.fileHash) &&
        typeof s.accountNumber === "string" &&
        /^\d{10}$/.test(s.accountNumber) &&
        typeof s.periodStart === "string" &&
        typeof s.periodEnd === "string" &&
        validIsoDate(s.periodStart) &&
        validIsoDate(s.periodEnd) &&
        s.periodStart <= s.periodEnd &&
        [s.openingBalance, s.closingBalance, s.debit, s.credit, s.pages, s.rows].every(safe) &&
        s.pages > 0 &&
        s.rows > 0 &&
        s.openingBalance + s.credit - s.debit === s.closingBalance,
    ) &&
    new Set(l.statements.map((s) => s.fileHash)).size === l.statements.length &&
    l.records.every(
      (r) =>
        r &&
        typeof r.id === "string" &&
        !!r.id &&
        typeof r.date === "string" &&
        validIsoDate(r.date) &&
        typeof r.description === "string" &&
        typeof r.note === "string" &&
        typeof r.channel === "string" &&
        [r.debit, r.credit, r.balance, r.page, r.row].every(safe) &&
        r.page > 0 &&
        r.row > 0 &&
        r.debit > 0 !== r.credit > 0 &&
        l.statements.some(
          (s) => s.fileHash === r.fileHash && r.date >= s.periodStart && r.date <= s.periodEnd,
        ),
    ) &&
    new Set(l.records.map((r) => r.id)).size === l.records.length
  );
}
/** Match only the explicit KKP/KKB beneficiary account suffix and opposite amount/date evidence. */
export function markScbCounterparts(state: FinanceState): FinanceState {
  const l = state.dimeSave;
  if (!l) return state;
  const tails = [...new Set(l.statements.map((s) => s.accountNumber.slice(-4)))];
  let changed = false;
  const transactions = state.transactions.map((t) => {
    if (
      t.accountId !== "scb-main" ||
      !t.direction ||
      !/(KKP|KKB|เกียรตินาคิน)/i.test(t.description) ||
      !tails.some((tail) => new RegExp(`(?:x|\\*|•|\\s)${tail}(?:\\D|$)`, "i").test(t.description))
    )
      return t;
    const matches = l.records.filter(
      (r) =>
        /ต่างธนาคาร|จากต่าง/.test(r.description) &&
        Math.abs(Date.parse(r.date) - Date.parse(t.date)) <= 86400000 &&
        (t.direction === "out" ? r.credit : r.debit) === t.amount,
    );
    if (matches.length !== 1 || t.kind === "transfer") return t;
    const evidence = matches[0];
    const candidates = state.transactions.filter(
      (other) =>
        other.accountId === "scb-main" &&
        other.direction === t.direction &&
        other.amount === t.amount &&
        /(KKP|KKB|เกียรตินาคิน)/i.test(other.description) &&
        tails.some((tail) =>
          new RegExp(`(?:x|\\*|•|\\s)${tail}(?:\\D|$)`, "i").test(other.description),
        ) &&
        Math.abs(Date.parse(other.date) - Date.parse(evidence.date)) <= 86400000,
    );
    if (candidates.length !== 1) return t;
    changed = true;
    return {
      ...t,
      kind: "transfer" as const,
      categoryId: "investment",
      reviewed: true,
      classificationReason: "โอนภายใน SCB ↔ Dime Save · ตรวจคู่ยอด KKP",
    };
  });
  return changed ? { ...state, transactions } : state;
}

import { assetUrl } from "@/lib/asset-url";
import {
  categoryCatalog,
  resolveCategoryId,
  canUseCategoryKind,
} from "@/features/finance/services/categories";
import { getCategory } from "@/features/finance/config";
import { parseBaht } from "@/lib/format";
import type { FinanceState, StatementRecord, Transaction } from "@/features/finance/types";

const MONEY = "[-+]?[\\d,]+\\.\\d{2}";
const ROW = new RegExp(
  `^\\s*(\\d{2}/\\d{2}/\\d{2})\\s+(.*?)\\s+(${MONEY})\\s+(${MONEY})\\s+DESC\\s*:\\s*(.*)$`,
);

/** Read an exact bank amount; fail closed if the document layout is unexpected. */
function bankMoney(value: string): number {
  const amount = parseBaht(value);
  if (amount === null) throw new Error("รูปแบบจำนวนเงินใน statement ไม่ถูกต้อง");
  return amount;
}

/** Convert SCB's printed day/month/year without locale-dependent Date parsing. */
function bankDate(value: string): string {
  const [day, month, year] = value.split("/");
  const expanded = year.length === 2 ? 2000 + Number(year) : Number(year);
  const normalized = `${expanded}-${month}-${day}`;
  if (new Date(normalized).toISOString().slice(0, 10) !== normalized)
    throw new Error("วันที่ใน statement ไม่ถูกต้อง");
  return normalized;
}

/** Suggest only explicit purposes; person-to-person transfers remain unclassified. */
export function suggestScbCategory(
  description: string,
  note: string,
  incoming: boolean,
  amount?: number,
): Pick<Transaction, "kind" | "categoryId" | "classificationReason"> {
  const text = `${description} ${note}`.toLowerCase();
  if (incoming) {
    if (/\bpay\b\s+\d+\s+/.test(text))
      return {
        kind: "income",
        categoryId: "salary",
        classificationReason: "รายการ PAY จากนายจ้างใน statement",
      };
    if (/ดอกเบี้ย|interest/.test(text))
      return {
        kind: "income",
        categoryId: "other-income",
        classificationReason: "ดอกเบี้ยตามรายละเอียด",
      };
    return {
      kind: "unclassified",
      categoryId: "uncategorized",
      classificationReason: "เงินเข้าที่ต้องยืนยันว่าเป็นรายได้ เงินคืน เงินกู้ หรือโอนภายใน",
    };
  }
  if (/จ่ายบิล|bill\s*payment/i.test(description) && amount !== undefined) {
    if (amount > 0 && amount < 10000)
      return {
        kind: "expense",
        categoryId: "food",
        classificationReason: "กฎของคุณ: จ่ายบิลต่ำกว่า 100 บาท จัดเป็นอาหาร",
      };
    if (amount > 100000)
      return {
        kind: "expense",
        categoryId: "shopping",
        classificationReason: "กฎของคุณ: จ่ายบิลเกิน 1,000 บาท จัดเป็นของใช้และช้อปปิ้ง",
      };
  }
  const rules: [RegExp, Transaction["kind"], string, string][] = [
    [
      /ยืมเงิน|ให้ยืม|คืนเงินยืม/,
      "unclassified",
      "loans",
      "เกี่ยวกับยืม/คืนเงิน ต้องยืนยันก่อนนับรายจ่าย",
    ],
    [
      /true money|true wallet|เติมเงิน|shopeepay|rabbit line/,
      "unclassified",
      "wallet",
      "Wallet/ตัวกลาง ต้องตรวจเพื่อกันนับซ้ำ",
    ],
    [
      /innovest|scbam|กองทุน|ซื้อหุ้น|ลงทุน/,
      "investment",
      "investment",
      "ข้อความระบุการลงทุน ต้องตรวจยืนยัน",
    ],
    [/หอพัก|ค่าเช่า|เช่าห้อง/, "expense", "housing", "บันทึกระบุค่าเช่าหรือหอพัก"],
    [
      /ค่าไฟ|ค่าเน็ต|ค่าอินเทอร์เน็ต|การไฟฟ้า|การประปา|netflix|spotify/,
      "expense",
      "bills",
      "ข้อความระบุบิลหรือบริการ",
    ],
    [
      /อาหาร|กาแฟ|ก๋วยเตี๋ยว|เตี๋ยว|ข้าว|หมูกระทะ|หมูปิ้ง|kfc|coffee|cafe|café|sun vending/,
      "expense",
      "food",
      "ชื่อร้านหรือโน้ตสื่อถึงอาหาร/เครื่องดื่ม",
    ],
    [
      /dn mart|shopee|lazada|lotus|big c|daiso/,
      "expense",
      "shopping",
      "ร้านค้าปลีก ต้องตรวจหมวดย่อย",
    ],
    [/grab|bts|mrt|ทางด่วน|ค่าน้ำมัน|ปตท|ptt /, "expense", "transport", "ข้อความสื่อถึงการเดินทาง"],
    [/โรงพยาบาล|คลินิก|ร้านยา|ประกันสุขภาพ/, "expense", "health", "ข้อความสื่อถึงสุขภาพ"],
    [/ถอนเงิน|cash withdrawal|atm/, "unclassified", "cash", "เงินสดที่ยังไม่ทราบการใช้งาน"],
  ];
  const found = rules.find(([pattern]) => pattern.test(text));
  return found
    ? { kind: found[1], categoryId: found[2], classificationReason: found[3] }
    : {
        kind: "unclassified",
        categoryId: "uncategorized",
        classificationReason: "ยังไม่ทราบวัตถุประสงค์จาก statement",
      };
}

/** Parse every page, validate running balances and statement totals, then return staged records. */
export function parseScbPages(
  pages: string[],
  fileName: string,
  fileHash: string,
): { transactions: Transaction[]; statement: StatementRecord } {
  const text = pages.join("\n");
  const period = text.match(/(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})/);
  if (!period) throw new Error(`${fileName}: ไม่พบช่วงวันที่ statement SCB`);
  const periodStart = bankDate(period[1]),
    periodEnd = bankDate(period[2]);
  const debitPrinted = text.match(new RegExp(`TOTAL AMOUNTS \\(Debit\\)\\s+(${MONEY})`));
  const creditPrinted = text.match(new RegExp(`TOTAL AMOUNTS \\(Credit\\)\\s+(${MONEY})`));
  const counts = text.match(/TOTAL ITEMS\s+(\d+)\s+(\d+)/);
  if (!debitPrinted || !creditPrinted || !counts)
    throw new Error(`${fileName}: ไม่พบยอดรวมและจำนวนรายการท้ายเอกสาร`);
  let openingBalance: number | undefined,
    balance = 0;
  const transactions: Transaction[] = [];
  for (const [pageIndex, page] of pages.entries()) {
    const brought = page.match(new RegExp(`BALANCE BROUGHT FORWARD\\)\\s+(${MONEY})`));
    if (!brought) throw new Error(`${fileName} หน้า ${pageIndex + 1}: ไม่พบยอดยกมา`);
    const pageOpening = bankMoney(brought[1]);
    if (openingBalance === undefined) openingBalance = balance = pageOpening;
    if (balance !== pageOpening)
      throw new Error(`${fileName} หน้า ${pageIndex + 1}: ยอดยกมาข้ามหน้าไม่ตรง`);
    let active = false,
      row = 0,
      current: Transaction | undefined,
      textField: "description" | "note" = "description";
    for (const line of page.split(/\r?\n/)) {
      if (line.includes("BALANCE BROUGHT FORWARD")) {
        active = true;
        continue;
      }
      if (!active) continue;
      if (
        /TOTAL AMOUNTS|TOTAL ITEMS|BALANCE CARRIED FORWARD|ยอดเงินคงเหลือยกไป|เอกสารฉบับนี้|This document|หมายเหตุ|คำอธิบาย/.test(
          line,
        )
      ) {
        active = false;
        continue;
      }
      const match = line.match(ROW);
      if (match) {
        const [, printedDate, prefix, printedAmount, printedBalance, description] = match;
        const amount = bankMoney(printedAmount),
          closing = bankMoney(printedBalance),
          delta = closing - balance;
        if (Math.abs(delta) !== amount)
          throw new Error(`${fileName} หน้า ${pageIndex + 1}: ยอดรายการไม่สัมพันธ์กับยอดคงเหลือ`);
        const date = bankDate(printedDate);
        if (date < periodStart || date > periodEnd)
          throw new Error(`${fileName}: รายการอยู่นอกช่วงวันที่เอกสาร`);
        row++;
        current = {
          id: `scb-${fileHash.slice(0, 16)}-${pageIndex + 1}-${row}`,
          date,
          description: description.trim(),
          amount,
          direction: delta > 0 ? "in" : "out",
          kind: "unclassified",
          categoryId: "uncategorized",
          note: "",
          reviewed: false,
          accountId: "scb-main",
          source: "scb",
          original: { date, description: description.trim(), amount },
          bank: {
            debit: delta < 0 ? amount : 0,
            credit: delta > 0 ? amount : 0,
            balance: closing,
            time: prefix.match(/\d{2}:\d{2}/)?.[0] ?? null,
            code: prefix.match(/\b[A-Z]\d\b/)?.[0] ?? null,
            channel: prefix.trim().split(/\s+/).at(-1) ?? "",
            fileName,
            fileHash,
            page: pageIndex + 1,
            row,
          },
        };
        transactions.push(current);
        textField = "description";
        balance = closing;
      } else if (/^\s*\d{2}\/\d{2}\/\d{2}\b/.test(line))
        throw new Error(`${fileName} หน้า ${pageIndex + 1}: มีรายการที่อ่านไม่สำเร็จ`);
      else if (current && /NOTE\s*:/.test(line)) {
        const note = line
          .split(/NOTE\s*:/)
          .slice(1)
          .join(":")
          .trim();
        current.note = note === "-" ? "" : note;
        textField = "note";
      } else if (current && line.trim()) {
        if (textField === "description") {
          current.description += ` ${line.trim()}`;
          if (current.original) current.original.description = current.description;
        } else current.note = [current.note, line.trim()].filter(Boolean).join(" ");
      }
    }
  }
  if (openingBalance === undefined) throw new Error("ไม่พบยอดเงินตั้งต้น");
  const debit = transactions.reduce((sum, item) => sum + (item.bank?.debit ?? 0), 0),
    credit = transactions.reduce((sum, item) => sum + (item.bank?.credit ?? 0), 0);
  const debitCount = transactions.filter((item) => item.direction === "out").length,
    creditCount = transactions.length - debitCount;
  const checks = {
    debitMatches: debit === bankMoney(debitPrinted[1]),
    creditMatches: credit === bankMoney(creditPrinted[1]),
    debitCountMatches: debitCount === Number(counts[1]),
    creditCountMatches: creditCount === Number(counts[2]),
    closingMatches: openingBalance + credit - debit === balance,
  };
  if (!Object.values(checks).every(Boolean))
    throw new Error(`${fileName}: จำนวนรายการหรือยอดรวมไม่ตรงต้นฉบับ จึงยังไม่ให้นำเข้า`);
  for (const item of transactions)
    Object.assign(
      item,
      suggestScbCategory(item.description, item.note, item.direction === "in", item.amount),
    );
  return {
    transactions,
    statement: {
      id: `scb-${fileHash.slice(0, 20)}`,
      fileName,
      fileHash,
      periodStart,
      periodEnd,
      pages: pages.length,
      rows: transactions.length,
      debitCount,
      creditCount,
      debit,
      credit,
      openingBalance,
      closingBalance: balance,
      checks,
    },
  };
}

/** Reclassify unreviewed SCB records only; manual decisions and source evidence stay intact. */
export function applyScbCategories(state: FinanceState): FinanceState {
  let changed = false;
  const catalog = categoryCatalog(state);
  const transactions = state.transactions.map((item) => {
    if (item.source !== "scb" || item.reviewed || item.updatedAt) return item;
    const rule = state.rules.find(
      (rule) => rule.description.toLowerCase() === item.description.toLowerCase(),
    );
    const suggested = rule
      ? {
          kind: rule.kind,
          categoryId: rule.categoryId,
          classificationReason: "ใช้กฎที่คุณยืนยันไว้",
          reviewed: true,
        }
      : suggestScbCategory(item.description, item.note, item.direction === "in", item.amount);
    const category = getCategory(resolveCategoryId(suggested.categoryId, state), catalog);
    const kind = rule?.kind ?? category.kind;
    const compatible = canUseCategoryKind([item], kind);
    const proposed = {
      ...suggested,
      categoryId: compatible ? category.id : "uncategorized",
      kind: compatible ? kind : ("unclassified" as const),
      ...(!compatible
        ? { reviewed: false, classificationReason: "หมวดที่จำไว้ไม่ตรงกับทิศทางเงิน กรุณาตรวจสอบ" }
        : {}),
    };
    if (Object.entries(proposed).every(([key, value]) => item[key as keyof Transaction] === value))
      return item;
    changed = true;
    return { ...item, ...proposed };
  });
  return changed ? { ...state, transactions } : state;
}

/** Merge text items by visual baseline; coordinates avoid relying on PDF object order. */
export function groupPdfText(items: { str: string; transform: number[] }[]): string {
  const lines: { y: number; items: { x: number; str: string }[] }[] = [];
  for (const item of items) {
    if (!item.str.trim()) continue;
    const y = item.transform[5],
      x = item.transform[4];
    let line = lines.find((candidate) => Math.abs(candidate.y - y) < 1.5);
    if (!line) {
      line = { y, items: [] };
      lines.push(line);
    }
    line.items.push({ x, str: item.str });
  }
  return lines
    .sort((a, b) => b.y - a.y)
    .map((line) =>
      line.items
        .sort((a, b) => a.x - b.x)
        .map((item) => item.str)
        .join(" "),
    )
    .join("\n");
}

/** Open an encrypted PDF in a local Web Worker; the password is never persisted or sent away. */
export async function readScbPdf(file: File, password: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = assetUrl("/pdf.worker.min.mjs");
  const buffer = await file.arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), password, useSystemFonts: true });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= document.numPages; index++) {
      const content = await (await document.getPage(index)).getTextContent();
      pages.push(
        groupPdfText(
          content.items.filter(
            (item): item is Extract<typeof item, { str: string }> => "str" in item,
          ),
        ),
      );
    }
    return parseScbPages(pages, file.name, hash);
  } finally {
    await task.destroy();
  }
}

import { ACCOUNT_ID, DEFAULT_CATEGORIES } from "../config";
import { resolveCategoryId } from "./categories";
import { parseBaht } from "@/lib/format";
import type {
  Category,
  CategoryRule,
  FinanceState,
  ImportResult,
  Transaction,
  TransactionKind,
} from "../types";

/** Parse RFC-4180-style CSV, including quotes, embedded newlines, and UTF-8 BOM. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') {
        cell += '"';
        index++;
      } else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[index + 1] === "\n") index++;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("CSV มีเครื่องหมายคำพูดเปิดค้าง กรุณาตรวจไฟล์");
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

/** Validate an exact ISO date, including impossible month lengths and leap years. */
export function validIsoDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/** Produce a collision-free comparison key without reducing the original text to a hash. */
function rowKey(date: string, description: string, amount: number, kind: TransactionKind): string {
  return JSON.stringify([date, description.trim().toLocaleLowerCase("th-TH"), amount, kind]);
}

/** Validate the documented CSV schema and flag matching occurrences for user review. */
export function importCsv(
  text: string,
  existing: Transaction[],
  rules: CategoryRule[] = [],
  categories: readonly Category[] = DEFAULT_CATEGORIES,
  deletedCategories: FinanceState["deletedCategories"] = [],
): ImportResult {
  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error("ไฟล์ต้องมีหัวตารางและอย่างน้อยหนึ่งรายการ");
  const headers = rows[0].map((value) => value.trim().toLowerCase());
  for (const required of ["date", "description", "amount", "type"])
    if (!headers.includes(required))
      throw new Error(`ไม่พบคอลัมน์ ${required} กรุณาใช้ไฟล์ตัวอย่าง`);
  const known = new Map<string, number>();
  for (const item of existing) {
    const key = rowKey(item.date, item.description, item.amount, item.kind);
    known.set(key, (known.get(key) ?? 0) + 1);
  }
  const occurrences = new Map<string, number>();
  const result: ImportResult = { transactions: [], errors: [], duplicates: 0 };
  for (let index = 1; index < rows.length; index++) {
    const cells = rows[index];
    /** Read an optional column by its normalized header without positional assumptions. */
    const get = (key: string) => (cells[headers.indexOf(key)] ?? "").trim();
    const date = get("date"),
      description = get("description"),
      amount = parseBaht(get("amount")),
      kind = get("type") as TransactionKind;
    if (
      !validIsoDate(date) ||
      !description ||
      amount === null ||
      amount <= 0 ||
      !["income", "expense", "investment", "transfer", "unclassified"].includes(kind) ||
      (kind === "unclassified" && !["in", "out"].includes(get("direction")))
    ) {
      result.errors.push(`แถว ${index + 1}: วันที่ รายละเอียด ยอดเงิน หรือประเภทไม่ถูกต้อง`);
      continue;
    }
    const key = rowKey(date, description, amount, kind);
    const occurrence = (occurrences.get(key) ?? 0) + 1;
    occurrences.set(key, occurrence);
    const duplicate = occurrence <= (known.get(key) ?? 0);
    if (duplicate) result.duplicates++;
    const rule = rules.find(
      (item) =>
        description.toLocaleLowerCase("th-TH") === item.description.toLocaleLowerCase("th-TH"),
    );
    const requestedCategory = resolveCategoryId(get("category"), { deletedCategories });
    const categoryId = resolveCategoryId(
      rule?.categoryId ??
        (categories.some((item) => item.id === requestedCategory)
          ? requestedCategory
          : kind === "income"
            ? "other-income"
            : kind === "investment"
              ? "investment"
              : kind === "transfer"
                ? "transfer"
                : "uncategorized"),
      { deletedCategories },
    );
    result.transactions.push({
      id: `csv-${index}-${date}-${occurrence}`,
      date,
      description,
      amount,
      kind: rule?.kind ?? kind,
      direction: ["in", "out"].includes(get("direction"))
        ? (get("direction") as "in" | "out")
        : kind === "transfer"
          ? undefined
          : kind === "income"
            ? "in"
            : "out",
      categoryId,
      note: get("note"),
      reviewed: !!rule || categoryId !== "uncategorized",
      source: "csv",
      accountId: ACCOUNT_ID,
      original: { date, description, amount },
      fingerprint: duplicate ? "possible-duplicate" : undefined,
    });
  }
  return result;
}

/** Escape CSV fields and neutralize spreadsheet formulas in user-provided text. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Export the portable CSV schema while keeping amounts in readable baht. */
export function exportCsv(transactions: Transaction[]): string {
  const rows = transactions.map((item) =>
    [
      item.date,
      item.description,
      (item.amount / 100).toFixed(2),
      item.kind,
      item.categoryId,
      item.note,
      item.direction ?? "",
    ]
      .map(csvCell)
      .join(","),
  );
  return "\uFEFFdate,description,amount,type,category,note,direction\r\n" + rows.join("\r\n");
}

export const CSV_TEMPLATE =
  "date,description,amount,type,category,note\r\n2026-10-01,เงินเดือน,60000,income,salary,\r\n2026-10-02,ค่าเช่า,12000,expense,housing,\r\n2026-10-04,เติมพอร์ตลงทุน,15000,investment,investment,\r\n";

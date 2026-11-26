import type { Category, Section, TransactionKind } from "./types";

export const STORAGE_KEY = "moneta.finance.v1";
export const THEME_KEY = "moneta.theme.v1";
export const GLASS_KEY = "moneta.glass.v1";
export const DEMO_MONTH = "2026-10";
export const ACCOUNT_ID = "scb-main";
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const NAVIGATION: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "ภาพรวม", icon: "home" },
  { id: "accounts", label: "บัญชี", icon: "card" },
  { id: "transactions", label: "รายการ", icon: "list" },
  { id: "analytics", label: "วิเคราะห์", icon: "chart" },
  { id: "budget", label: "แผนแบ่งเงิน", icon: "layers" },
  { id: "goals", label: "เป้าหมาย", icon: "flag" },
  { id: "investments", label: "การลงทุน", icon: "trending" },
  { id: "import", label: "นำเข้าข้อมูล", icon: "upload" },
];
export const KIND_LABELS: Record<TransactionKind, string> = {
  unclassified: "ยังไม่ทราบวัตถุประสงค์",
  income: "เงินเข้า",
  expense: "ค่าใช้จ่าย",
  investment: "ลงทุน",
  transfer: "โอนภายใน",
};
export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: "wallet",
    label: "Wallet / ตัวกลาง (รอตรวจ)",
    color: "#8f9fc2",
    icon: "wallet",
    kind: "unclassified",
  },
  {
    id: "loans",
    label: "ยืม / คืนเงิน (รอตรวจ)",
    color: "#e6a078",
    icon: "transfer",
    kind: "unclassified",
  },
  {
    id: "cash",
    label: "ถอนเงินสด (รอตรวจ)",
    color: "#a0b0b2",
    icon: "wallet",
    kind: "unclassified",
  },
  { id: "salary", label: "เงินเดือน", color: "#17a999", icon: "briefcase", kind: "income" },
  { id: "other-income", label: "รายได้อื่น", color: "#39b79c", icon: "wallet", kind: "income" },
  { id: "family", label: "เงินจากครอบครัว", color: "#5bb8aa", icon: "users", kind: "income" },
  { id: "housing", label: "ที่อยู่อาศัย", color: "#50bcd3", icon: "home", kind: "expense" },
  { id: "food", label: "อาหารและเครื่องดื่ม", color: "#aa80ee", icon: "food", kind: "expense" },
  { id: "transport", label: "การเดินทาง", color: "#efb269", icon: "car", kind: "expense" },
  {
    id: "shopping",
    label: "ของใช้และช้อปปิ้ง",
    color: "#ee8ca3",
    icon: "shopping",
    kind: "expense",
  },
  { id: "bills", label: "บิลและสมาชิก", color: "#6c8ce5", icon: "receipt", kind: "expense" },
  { id: "health", label: "สุขภาพ", color: "#65b6ab", icon: "heart", kind: "expense" },
  { id: "leisure", label: "ไลฟ์สไตล์", color: "#d4a4ef", icon: "sparkles", kind: "expense" },
  { id: "gaming", label: "เติมเกม", color: "#8b7cf8", icon: "gamepad", kind: "expense" },
  { id: "investment", label: "เงินลงทุน", color: "#9b77ef", icon: "trending", kind: "investment" },
  { id: "savings", label: "โอนออมเงิน", color: "#74b1ed", icon: "flag", kind: "transfer" },
  {
    id: "transfer",
    label: "โอนระหว่างบัญชี",
    color: "#a7a7b0",
    icon: "transfer",
    kind: "transfer",
  },
  {
    id: "shopping-food",
    label: "อาหาร",
    labelEn: "Food",
    color: "#aa80ee",
    icon: "food",
    kind: "expense",
    parentId: "shopping",
  },
  {
    id: "shopping-supplements",
    label: "อาหารเสริม",
    labelEn: "Supplements",
    color: "#65b6ab",
    icon: "heart",
    kind: "expense",
    parentId: "shopping",
  },
  {
    id: "shopping-skincare",
    label: "skincare",
    labelEn: "Skincare",
    color: "#d4a4ef",
    icon: "sparkles",
    kind: "expense",
    parentId: "shopping",
  },
  {
    id: "shopping-electronics",
    label: "อิเล็กทรอนิกส์",
    labelEn: "Electronics",
    color: "#50bcd3",
    icon: "briefcase",
    kind: "expense",
    parentId: "shopping",
  },
  {
    id: "shopping-clothing",
    label: "เสื้อผ้า",
    labelEn: "Clothing",
    color: "#ee8ca3",
    icon: "shopping",
    kind: "expense",
    parentId: "shopping",
  },
  {
    id: "shopping-health",
    label: "ของใช้สุขภาพ",
    labelEn: "Health supplies",
    color: "#65b6ab",
    icon: "heart",
    kind: "expense",
    parentId: "shopping",
  },
  {
    id: "uncategorized",
    label: "ยังไม่จัดหมวด",
    color: "#b5b5bd",
    icon: "help",
    kind: "unclassified",
  },
];

/** Resolve a category safely, including deleted or imported unknown identifiers. */
export function getCategory(
  id: string,
  categories: readonly Category[] = DEFAULT_CATEGORIES,
): Category {
  return (
    categories.find((category) => category.id === id) ??
    categories.find((category) => category.id === "uncategorized") ??
    DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1]
  );
}

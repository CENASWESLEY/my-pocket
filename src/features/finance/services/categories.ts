import { DEFAULT_CATEGORIES } from "../config";
import type { Category, FinanceState } from "../types";
import { getLanguage, tr } from "@/lib/i18n";

export const CATEGORY_ICONS = [
  { id: "wallet", label: "กระเป๋าเงิน" },
  { id: "food", label: "อาหาร" },
  { id: "coffee", label: "กาแฟ" },
  { id: "shopping", label: "ช้อปปิ้ง" },
  { id: "home", label: "บ้าน" },
  { id: "car", label: "รถยนต์" },
  { id: "receipt", label: "บิล" },
  { id: "heart", label: "สุขภาพ" },
  { id: "gamepad", label: "เกม" },
  { id: "users", label: "ครอบครัว" },
  { id: "briefcase", label: "งาน" },
  { id: "trending", label: "ลงทุน" },
  { id: "flag", label: "เป้าหมาย" },
  { id: "transfer", label: "โอนเงิน" },
  { id: "plane", label: "ท่องเที่ยว" },
  { id: "sparkles", label: "ไลฟ์สไตล์" },
  { id: "help", label: "อื่น ๆ" },
] as const;

/** Defaults fill legacy backups; persisted definitions win by stable ID everywhere. */
export function categoryCatalog(state: Pick<FinanceState, "categories">): Category[] {
  const stored = new Map((state.categories ?? []).map((c) => [c.id, c]));
  return [
    ...DEFAULT_CATEGORIES.map((c) => stored.get(c.id) ?? c),
    ...(state.categories ?? []).filter((c) => !DEFAULT_CATEGORIES.some((d) => d.id === c.id)),
  ];
}

export function categoryLabel(category: Category): string {
  if (getLanguage() === "en" && category.labelEn) return category.labelEn;
  const original = DEFAULT_CATEGORIES.find((c) => c.id === category.id);
  return original?.label === category.label ? tr(category.label) : category.label;
}

/** Validate user data, including safe style values, stable system meanings and unique names. */
export function isCategoryCatalog(value: unknown): value is Category[] {
  if (!Array.isArray(value) || value.length > 200) return false;
  const kinds = ["income", "expense", "investment", "transfer", "unclassified"];
  return (
    value.every((c) => {
      if (!c || typeof c !== "object") return false;
      const original = DEFAULT_CATEGORIES.find((d) => d.id === c.id);
      return (
        typeof c.id === "string" &&
        (!!original || /^custom-[a-z0-9-]{1,80}$/.test(c.id)) &&
        typeof c.label === "string" &&
        c.label === c.label.trim() &&
        c.label.length > 0 &&
        c.label.length <= 80 &&
        (c.labelEn === undefined ||
          (typeof c.labelEn === "string" &&
            c.labelEn === c.labelEn.trim() &&
            c.labelEn.length <= 80)) &&
        typeof c.color === "string" &&
        /^#[0-9a-f]{6}$/i.test(c.color) &&
        CATEGORY_ICONS.some((icon) => icon.id === c.icon) &&
        kinds.includes(c.kind) &&
        (!original || original.kind === c.kind)
      );
    }) &&
    new Set(value.map((c) => c.id)).size === value.length &&
    new Set(value.map((c) => c.label.toLocaleLowerCase())).size === value.length
  );
}

/** Add or edit metadata atomically without rewriting transaction amounts or classifications. */
export function saveCategory(state: FinanceState, category: Category): FinanceState {
  const current = categoryCatalog(state);
  const existing = current.find((c) => c.id === category.id);
  if (existing && existing.kind !== category.kind) throw new Error("Category kind is immutable");
  const categories = existing
    ? current.map((c) => (c.id === category.id ? category : c))
    : [...current, category];
  if (!isCategoryCatalog(categories)) throw new Error("Invalid or duplicate category");
  return { ...state, categories };
}

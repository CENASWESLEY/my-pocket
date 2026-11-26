import { DEFAULT_CATEGORIES, getCategory } from "../config";
import type { Category, FinanceState, Transaction, TransactionKind } from "../types";
import { getLanguage, tr } from "@/lib/i18n";
import { cashDelta } from "./cash-movement";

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
export function categoryCatalog(
  state: Pick<FinanceState, "categories" | "deletedCategories">,
): Category[] {
  const stored = new Map((state.categories ?? []).map((c) => [c.id, c]));
  const deleted = new Set((state.deletedCategories ?? []).map((entry) => entry.category.id));
  const catalog = [
    ...DEFAULT_CATEGORIES.map((c) => stored.get(c.id) ?? c),
    ...(state.categories ?? []).filter((c) => !DEFAULT_CATEGORIES.some((d) => d.id === c.id)),
  ].filter((c) => !deleted.has(c.id));
  return catalog
    .filter((c) => !c.parentId || catalog.some((p) => p.id === c.parentId && !p.parentId))
    .map((c) => (c.parentId ? { ...c, kind: catalog.find((p) => p.id === c.parentId)!.kind } : c));
}

export function rootCategory(id: string, categories: readonly Category[]): Category {
  const category = getCategory(id, categories);
  return category.parentId
    ? (categories.find((c) => c.id === category.parentId) ?? category)
    : category;
}
export function isInCategory(
  actualId: string,
  categoryId: string,
  categories: readonly Category[],
): boolean {
  const category = getCategory(actualId, categories);
  return category.id === categoryId || category.parentId === categoryId;
}
export function categoryPath(category: Category, categories: readonly Category[]): string {
  const parent = categories.find((c) => c.id === category.parentId);
  return parent ? categoryLabel(parent) + " · " + categoryLabel(category) : categoryLabel(category);
}

export function categoryLabel(category: Category): string {
  if (getLanguage() === "en" && category.labelEn) return category.labelEn;
  const original = DEFAULT_CATEGORIES.find((c) => c.id === category.id);
  return original?.label === category.label ? tr(category.label) : category.label;
}

/** Validate user data, including safe style values, stable system meanings and unique names. */
export function isCategoryCatalog(value: unknown, complete = false): value is Category[] {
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
        (c.parentId === undefined || (typeof c.parentId === "string" && c.parentId !== c.id))
      );
    }) &&
    new Set(value.map((c) => c.id)).size === value.length &&
    new Set(value.map((c) => `${c.parentId ?? ""}:${c.label.toLocaleLowerCase()}`)).size ===
      value.length &&
    value.every(
      (c) =>
        !c.parentId ||
        (!complete && !value.some((p) => p.id === c.parentId)) ||
        value.some((p) => p.id === c.parentId && !p.parentId && p.kind === c.kind),
    )
  );
}

export function categoryRecords(state: FinanceState, id: string): Transaction[] {
  return [
    ...state.transactions,
    ...(state.deletedTransactions ?? []).map((e) => e.transaction),
  ].filter((t) => isInCategory(t.categoryId, id, categoryCatalog(state)));
}

/** A purpose edit must not turn a debit into income or reclassify known owned transfers. */
export function canUseCategoryKind(records: Transaction[], kind: TransactionKind): boolean {
  return records.every(
    (t) =>
      (t.kind !== "transfer" || kind === "transfer") &&
      (kind !== "income" || cashDelta(t) > 0) &&
      (!["expense", "investment"].includes(kind) || cashDelta(t) < 0),
  );
}

function reclassify(t: Transaction, category: Category): Transaction {
  const delta = cashDelta(t);
  return {
    ...t,
    categoryId: category.id,
    kind: category.kind,
    direction: t.direction ?? (delta === 0 ? undefined : delta > 0 ? "in" : "out"),
    updatedAt: new Date().toISOString(),
    original: t.original ?? { date: t.date, description: t.description, amount: t.amount },
  };
}

/** Update all references in one commit, including trash, remembered rules and allocation links. */
function moveReferences(state: FinanceState, id: string, target: Category): FinanceState {
  if (!canUseCategoryKind(categoryRecords(state, id), target.kind))
    throw new Error("Category direction conflict");
  const catalog = categoryCatalog(state);
  const matches = (categoryId: string) => isInCategory(categoryId, id, catalog);
  const destination = (categoryId: string) =>
    target.id === id ? { ...catalog.find((c) => c.id === categoryId)!, kind: target.kind } : target;
  return {
    ...state,
    transactions: state.transactions.map((t) =>
      matches(t.categoryId) ? reclassify(t, destination(t.categoryId)) : t,
    ),
    deletedTransactions: state.deletedTransactions?.map((e) =>
      matches(e.transaction.categoryId)
        ? { ...e, transaction: reclassify(e.transaction, destination(e.transaction.categoryId)) }
        : e,
    ),
    rules: state.rules.map((r) =>
      matches(r.categoryId)
        ? { ...r, categoryId: destination(r.categoryId).id, kind: target.kind }
        : r,
    ),
    allocations: state.allocations.map((a) =>
      a.categoryIds.some(matches)
        ? {
            ...a,
            categoryIds: [
              ...new Set(a.categoryIds.map((c) => (matches(c) ? destination(c).id : c))),
            ],
          }
        : a,
    ),
  };
}

/** Metadata and meaning are shared by every existing reference to this category. */
export function saveCategory(state: FinanceState, category: Category): FinanceState {
  const current = categoryCatalog(state);
  const existing = current.find((c) => c.id === category.id);
  if (category.parentId) {
    if (category.id === "uncategorized") throw new Error("Invalid category parent");
    const parent = current.find((c) => c.id === category.parentId && !c.parentId);
    if (!parent || parent.id === category.id || current.some((c) => c.parentId === category.id))
      throw new Error("Invalid category parent");
    category = { ...category, kind: parent.kind };
  }
  if (state.deletedCategories?.some((e) => e.category.id === category.id))
    throw new Error("Category is deleted");
  const categories = existing
    ? current.map((c) =>
        c.id === category.id
          ? category
          : c.parentId === category.id
            ? { ...c, kind: category.kind }
            : c,
      )
    : [...current, category];
  if (!isCategoryCatalog(categories, true)) throw new Error("Invalid or duplicate category");
  const next =
    existing && existing.kind !== category.kind
      ? moveReferences(state, category.id, category)
      : state;
  return { ...next, categories };
}

/** Keep a recoverable definition and a redirect so future imports cannot resurrect a deleted group. */
export function deleteCategory(
  state: FinanceState,
  id: string,
  replacementId: string,
): FinanceState {
  const catalog = categoryCatalog(state),
    category = catalog.find((c) => c.id === id),
    target = catalog.find((c) => c.id === replacementId);
  if (!category || !target || id === replacementId || id === "uncategorized")
    throw new Error("Invalid category deletion");
  const removed = catalog.filter((c) => isInCategory(c.id, id, catalog));
  if (removed.some((c) => c.id === target.id)) throw new Error("Invalid category deletion");
  const removedIds = new Set(removed.map((c) => c.id));
  const deletedAt = new Date().toISOString();
  const next = moveReferences(state, id, target);
  return {
    ...next,
    categories: catalog.filter((c) => !removedIds.has(c.id)),
    deletedCategories: [
      ...(state.deletedCategories ?? []).map((e) =>
        removedIds.has(e.replacementId) ? { ...e, replacementId } : e,
      ),
      ...removed.map((c) => ({
        category: c,
        replacementId,
        deletedAt,
        ...(c.id !== id ? { cascadeRootId: id } : {}),
      })),
    ],
  };
}

export function restoreCategory(state: FinanceState, id: string): FinanceState {
  const entry = state.deletedCategories?.find((e) => e.category.id === id);
  if (!entry) throw new Error("Category not found");
  const catalog = categoryCatalog(state);
  if (entry.category.parentId && !catalog.some((c) => c.id === entry.category.parentId))
    throw new Error("Parent category is deleted");
  const entries = state.deletedCategories!.filter(
    (e) => e.category.id === id || e.cascadeRootId === id,
  );
  const categories = [...catalog, ...entries.map((e) => e.category)];
  if (!isCategoryCatalog(categories, true)) throw new Error("Invalid or duplicate category");
  return {
    ...state,
    categories,
    deletedCategories: state.deletedCategories!.filter((e) => !entries.includes(e)),
  };
}

export function resolveCategoryId(
  id: string,
  state: Pick<FinanceState, "deletedCategories">,
): string {
  return state.deletedCategories?.find((e) => e.category.id === id)?.replacementId ?? id;
}

/** Resolve stale import references after automatic bank classification; physical cash stays unchanged. */
export function normalizeCategoryReferences(state: FinanceState): FinanceState {
  if (!state.deletedCategories?.length) return state;
  const catalog = categoryCatalog(state),
    byId = new Map(catalog.map((c) => [c.id, c]));
  let changed = false;
  function normalize(t: Transaction) {
    const id = resolveCategoryId(t.categoryId, state);
    if (id === t.categoryId) return t;
    changed = true;
    const category = byId.get(id)!;
    // Bank-verified owned transfers retain their accounting meaning after automatic matching.
    if (t.kind === "transfer") return { ...t, categoryId: id };
    if (canUseCategoryKind([t], category.kind)) return reclassify(t, category);
    return {
      ...t,
      categoryId: "uncategorized",
      kind: "unclassified" as const,
      direction: t.direction ?? (cashDelta(t) > 0 ? ("in" as const) : ("out" as const)),
    };
  }
  const transactions = state.transactions.map(normalize);
  const deletedTransactions = state.deletedTransactions?.map((e) => {
    const t = normalize(e.transaction);
    return t === e.transaction ? e : { ...e, transaction: t };
  });
  const rules = state.rules.map((r) => {
    const id = resolveCategoryId(r.categoryId, state);
    if (id === r.categoryId) return r;
    changed = true;
    return { ...r, categoryId: id, kind: byId.get(id)!.kind };
  });
  const allocations = state.allocations.map((a) => {
    const ids = a.categoryIds.map((id) => resolveCategoryId(id, state));
    if (ids.every((id, i) => id === a.categoryIds[i])) return a;
    changed = true;
    return { ...a, categoryIds: [...new Set(ids)] };
  });
  return changed ? { ...state, transactions, deletedTransactions, rules, allocations } : state;
}

export function isCategoryState(
  state: Pick<FinanceState, "categories" | "deletedCategories">,
): boolean {
  if (state.categories !== undefined && !isCategoryCatalog(state.categories)) return false;
  if (
    state.deletedCategories !== undefined &&
    (!Array.isArray(state.deletedCategories) ||
      state.deletedCategories.length > 500 ||
      !state.deletedCategories.every(
        (e) =>
          e &&
          isCategoryCatalog([e.category]) &&
          e.category.id !== "uncategorized" &&
          typeof e.replacementId === "string" &&
          typeof e.deletedAt === "string" &&
          (e.cascadeRootId === undefined || typeof e.cascadeRootId === "string") &&
          Number.isFinite(Date.parse(e.deletedAt)),
      ))
  )
    return false;
  const deleted = state.deletedCategories ?? [];
  if (
    new Set(deleted.map((e) => e.category.id)).size !== deleted.length ||
    state.categories?.some((c) => deleted.some((e) => e.category.id === c.id))
  )
    return false;
  const catalog = categoryCatalog(state);
  return (
    isCategoryCatalog(catalog, true) &&
    (state.categories ?? []).every(
      (c) => !c.parentId || catalog.some((p) => p.id === c.parentId),
    ) &&
    deleted.every((e) => catalog.some((c) => c.id === e.replacementId))
  );
}

/** One-time opt-in taxonomy migration. Reuses the normal move operation and never invents purchases. */
export function migrateCategoryHierarchy(state: FinanceState): FinanceState {
  if (state.categoryHierarchyVersion === 1) return state;
  const catalog = categoryCatalog(state);
  const health = catalog.find((c) => c.id === "health" && !c.parentId);
  const target = catalog.find((c) => c.id === "shopping-health");
  const next =
    health &&
    target &&
    health.kind === target.kind &&
    canUseCategoryKind(categoryRecords(state, health.id), target.kind)
      ? deleteCategory(state, health.id, target.id)
      : { ...state, categories: catalog };
  return { ...next, categoryHierarchyVersion: 1 };
}

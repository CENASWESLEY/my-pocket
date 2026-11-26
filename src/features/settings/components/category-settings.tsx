"use client";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/modal";
import { DownSelect } from "@/components/ui/down-select";
import { useCategories } from "@/features/finance/components/category-provider";
import { KIND_LABELS } from "@/features/finance/config";
import {
  CATEGORY_ICONS,
  categoryLabel,
  categoryPath,
  isInCategory,
  saveCategory,
  categoryRecords,
  canUseCategoryKind,
  deleteCategory,
  restoreCategory,
} from "@/features/finance/services/categories";
import type { Category, FinanceState, TransactionKind } from "@/features/finance/types";
import { tr } from "@/lib/i18n";

export function CategorySettings({
  state,
  onSave,
}: {
  state: FinanceState;
  onSave: (state: FinanceState) => boolean;
}) {
  const categories = useCategories();
  const [addingParentId, setAddingParentId] = useState<string | undefined>();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [error, setError] = useState("");
  const visible = categories.filter((c) =>
    `${c.label} ${c.labelEn ?? ""} ${categoryLabel(c)}`
      .toLocaleLowerCase()
      .includes(query.toLocaleLowerCase()),
  );
  return (
    <section className="panel category-settings">
      <div className="panel-heading">
        <div>
          <h2>{tr("หมวดหมู่รายการ")}</h2>
          <p>{tr("เพิ่มและแก้ไขที่นี่ครั้งเดียว ใช้ร่วมกันทั้งเว็บและรายการย้อนหลัง")}</p>
        </div>
        <button
          className="button primary"
          onClick={() => {
            setAddingParentId(undefined);
            setEditing("new");
          }}
        >
          <Icon name="plus" size={16} />
          {tr("เพิ่มหมวดหมู่")}
        </button>
      </div>
      <label className="search-field category-settings-search">
        <Icon name="search" size={18} />
        <input
          aria-label={tr("ค้นหาหมวดหมู่")}
          placeholder={tr("ค้นหาหมวดหมู่")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="category-settings-list">
        {categories
          .filter((c) => !c.parentId && visible.some((v) => v.id === c.id || v.parentId === c.id))
          .map((root) => (
            <div className="category-settings-group" key={root.id}>
              <div className="category-settings-item">
                <span
                  className="category-icon"
                  style={{ background: root.color + "1a", color: root.color }}
                >
                  <Icon name={root.icon} size={18} />
                </span>
                <div className="category-settings-name">
                  <strong>{categoryLabel(root)}</strong>
                  <small>{tr(KIND_LABELS[root.kind])}</small>
                </div>
                <button
                  className="icon-button"
                  aria-label={tr("เพิ่มหมวดย่อย") + " " + categoryLabel(root)}
                  onClick={() => {
                    setAddingParentId(root.id);
                    setEditing("new");
                  }}
                >
                  <Icon name="plus" size={16} />
                </button>
                <button
                  className="icon-button"
                  aria-label={tr("แก้ไขหมวดหมู่") + " " + categoryLabel(root)}
                  onClick={() => setEditing(root)}
                >
                  <Icon name="edit" size={16} />
                </button>
              </div>
              {categories
                .filter(
                  (c) =>
                    c.parentId === root.id &&
                    (visible.some((v) => v.id === root.id) || visible.some((v) => v.id === c.id)),
                )
                .map((c) => (
                  <div className="category-settings-item category-settings-child" key={c.id}>
                    <span
                      className="category-icon"
                      style={{ background: c.color + "1a", color: c.color }}
                    >
                      <Icon name={c.icon} size={16} />
                    </span>
                    <div className="category-settings-name">
                      <strong>{categoryLabel(c)}</strong>
                      <small>{tr("หมวดย่อย")}</small>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={tr("แก้ไขหมวดย่อย") + " " + categoryLabel(c)}
                      onClick={() => setEditing(c)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                  </div>
                ))}
            </div>
          ))}
      </div>
      {!visible.length && <p className="empty-state">{tr("ไม่พบหมวดหมู่")}</p>}
      <p className="footnote">{tr("หมวดหมู่บันทึกพร้อมข้อมูลของคุณ และรวมอยู่ในไฟล์สำรอง JSON")}</p>
      {!!state.deletedCategories?.length && (
        <details className="category-deleted">
          <summary>
            {tr("หมวดหมู่ที่ลบ")} · {state.deletedCategories.length}
          </summary>
          <p className="footnote">{tr("กู้คืนหมวดหมู่ได้ รายการที่ย้ายไปแล้วจะคงหมวดปลายทาง")}</p>
          {state.deletedCategories.map(({ category: c }) => (
            <div className="settings-row" key={c.id}>
              <strong>{categoryLabel(c)}</strong>
              <button
                className="button secondary"
                aria-label={tr("กู้คืนหมวดหมู่") + " " + categoryLabel(c)}
                onClick={() => {
                  try {
                    if (onSave(restoreCategory(state, c.id))) setError("");
                  } catch (reason) {
                    setError(
                      tr(
                        reason instanceof Error && reason.message === "Parent category is deleted"
                          ? "กู้คืนหมวดหลักก่อนกู้คืนหมวดย่อย"
                          : "กู้คืนไม่ได้ เนื่องจากชื่อซ้ำกับหมวดหมู่ที่ใช้อยู่",
                      ),
                    );
                  }
                }}
              >
                {tr("กู้คืนหมวดหมู่")}
              </button>
            </div>
          ))}
        </details>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {editing && (
        <CategoryEditor
          key={editing === "new" ? "new-" + (addingParentId ?? "root") : editing.id}
          category={editing === "new" ? undefined : editing}
          state={state}
          initialParentId={editing === "new" ? addingParentId : undefined}
          onClose={() => setEditing(null)}
          onSave={(category) => {
            const saved = onSave(saveCategory(state, category));
            if (saved) setEditing(null);
            return saved;
          }}
          onDelete={
            editing !== "new" && editing.id !== "uncategorized"
              ? (replacementId) => {
                  const saved = onSave(deleteCategory(state, editing.id, replacementId));
                  if (saved) setEditing(null);
                  return saved;
                }
              : undefined
          }
        />
      )}
    </section>
  );
}

function CategoryEditor({
  category,
  onClose,
  onSave,
  state,
  onDelete,
  initialParentId,
}: {
  category?: Category;
  initialParentId?: string;
  onClose: () => void;
  onSave: (category: Category) => boolean;
  state: FinanceState;
  onDelete?: (replacementId: string) => boolean;
}) {
  const catalog = useCategories();
  const initialParent = catalog.find((c) => c.id === initialParentId);
  const [draft, setDraft] = useState<Category>(
    () =>
      category ?? {
        id: `custom-${crypto.randomUUID()}`,
        label: "",
        labelEn: "",
        color: "#8b7cf8",
        icon: "wallet",
        kind: initialParent?.kind ?? "expense",
        parentId: initialParent?.id,
      },
  );
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const records = category ? categoryRecords(state, category.id) : [];
  const targets = useCategories().filter(
    (c) =>
      (!category || !isInCategory(c.id, category.id, catalog)) &&
      canUseCategoryKind(records, c.kind),
  );
  const [replacementId, setReplacementId] = useState(
    targets.find((c) => c.id === "uncategorized")?.id ?? targets[0]?.id ?? "",
  );
  function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      if (
        !onSave({
          ...draft,
          label: draft.label.trim().replace(/\s+/g, " "),
          labelEn: draft.labelEn?.trim() || undefined,
        })
      )
        setError(tr("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"));
    } catch (reason) {
      setError(
        tr(
          reason instanceof Error && reason.message === "Category direction conflict"
            ? "ประเภทนี้ขัดกับทิศทางเงินหรือรายการโอนภายในที่มีอยู่"
            : "กรุณาตรวจชื่อหมวดหมู่ ชื่อต้องไม่ว่างหรือซ้ำกับหมวดอื่น",
        ),
      );
    }
  }
  return (
    <Modal
      title={tr(
        deleting
          ? "ลบหมวดหมู่"
          : category
            ? category.parentId
              ? "แก้ไขหมวดย่อย"
              : "แก้ไขหมวดหมู่"
            : draft.parentId
              ? "เพิ่มหมวดย่อย"
              : "เพิ่มหมวดหมู่",
      )}
      onClose={onClose}
    >
      {deleting ? (
        <div className="form-grid">
          <p className="full">
            {tr(
              "รายการและกฎที่ใช้หมวดนี้จะย้ายไปหมวดที่เลือก โดยคงจำนวนเงิน วันที่ และข้อมูลต้นฉบับ",
            )}
          </p>
          <p className="source-note full">
            {category && categoryLabel(category)} · {records.length} {tr("รายการ")}
          </p>
          <label className="full">
            {tr("ย้ายไปหมวดหมู่")}
            <DownSelect
              label={tr("หมวดหมู่ปลายทาง")}
              value={replacementId}
              options={targets.map((c) => ({ value: c.id, label: categoryPath(c, catalog) }))}
              onChange={setReplacementId}
            />
          </label>
          {!targets.length && (
            <p className="error-message full">
              {tr("กรุณาสร้างหมวดปลายทางที่รองรับประเภทและทิศทางของรายการก่อน")}
            </p>
          )}
          {error && (
            <p className="error-message full" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions full">
            <button
              className="button secondary"
              onClick={() => {
                setDeleting(false);
                setError("");
              }}
            >
              {tr("กลับไปแก้ไข")}
            </button>
            <button
              className="button primary"
              disabled={!replacementId}
              onClick={() => {
                try {
                  if (!onDelete?.(replacementId)) setError(tr("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"));
                } catch {
                  setError(tr("ประเภทนี้ขัดกับทิศทางเงินหรือรายการโอนภายในที่มีอยู่"));
                }
              }}
            >
              {tr("ยืนยันลบหมวดหมู่")}
            </button>
          </div>
        </div>
      ) : (
        <form className="form-grid" onSubmit={submit}>
          <label className="full">
            {tr("อยู่ภายใต้หมวด")}
            <DownSelect
              label={tr("อยู่ภายใต้หมวด")}
              value={draft.parentId ?? ""}
              options={[
                { value: "", label: tr("เป็นหมวดหลัก") },
                ...catalog
                  .filter((c) => !c.parentId && c.id !== draft.id)
                  .map((c) => ({
                    value: c.id,
                    label: categoryLabel(c),
                    disabled:
                      draft.id === "uncategorized" ||
                      catalog.some((child) => child.parentId === draft.id) ||
                      !canUseCategoryKind(records, c.kind),
                  })),
              ]}
              onChange={(id) =>
                setDraft({
                  ...draft,
                  parentId: id || undefined,
                  kind: id ? catalog.find((c) => c.id === id)!.kind : draft.kind,
                })
              }
            />
          </label>

          <label className="full">
            {tr("ชื่อหมวดหมู่")}
            <input
              autoFocus
              required
              maxLength={80}
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
            />
          </label>
          <label className="full">
            {tr("ชื่อภาษาอังกฤษ (ไม่บังคับ)")}
            <input
              maxLength={80}
              value={draft.labelEn ?? ""}
              onChange={(e) => setDraft({ ...draft, labelEn: e.target.value })}
            />
          </label>
          <label>
            {tr("ประเภท")}
            {draft.parentId ? (
              <>
                <input
                  readOnly
                  aria-label={tr("ประเภทหมวดย่อย")}
                  value={tr(KIND_LABELS[draft.kind])}
                />
                <small>{tr("ใช้ประเภทเดียวกับหมวดหลัก")}</small>
              </>
            ) : (
              <>
                <DownSelect
                  label={tr("ประเภทหมวดหมู่")}
                  value={draft.kind}
                  options={Object.entries(KIND_LABELS).map(([value, label]) => ({
                    value,
                    label: tr(label),
                    disabled: !canUseCategoryKind(records, value as TransactionKind),
                  }))}
                  onChange={(kind) => setDraft({ ...draft, kind: kind as TransactionKind })}
                />
              </>
            )}
          </label>
          <label>
            {tr("ไอคอน")}
            <DownSelect
              label={tr("ไอคอนหมวดหมู่")}
              value={draft.icon}
              options={CATEGORY_ICONS.map((i) => ({ value: i.id, label: tr(i.label) }))}
              onChange={(icon) => setDraft({ ...draft, icon })}
            />
          </label>
          <label className="full">
            {tr("สีหมวดหมู่")}
            <input
              type="color"
              value={draft.color}
              onChange={(e) => setDraft({ ...draft, color: e.target.value })}
            />
          </label>
          <div className="category-color-presets full" aria-label={tr("สีแนะนำ")}>
            {["#8b7cf8", "#aa80ee", "#39b79c", "#50bcd3", "#ee8ca3", "#efb269", "#a7a7b0"].map(
              (color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={tr("ใช้สี") + " " + color}
                  aria-pressed={draft.color === color}
                  style={{ background: color }}
                  onClick={() => setDraft({ ...draft, color })}
                >
                  {draft.color === color && <Icon name="check" size={16} />}
                </button>
              ),
            )}
          </div>
          <div className="category-preview full">
            <span
              className="category-icon"
              style={{ background: `${draft.color}1a`, color: draft.color }}
            >
              <Icon name={draft.icon} />
            </span>
            <strong>{draft.label || tr("ตัวอย่างหมวดหมู่")}</strong>
            <small>{tr(KIND_LABELS[draft.kind])}</small>
          </div>
          <p className="footnote full">
            {tr(
              category
                ? "การเปลี่ยนประเภทจะอัปเดตรายการและกฎที่ใช้หมวดนี้ โดยคงจำนวนเงินและทิศทางเดิม ประเภทที่ขัดกับรายการเดิมเลือกไม่ได้"
                : "ประเภทใช้กำหนดการคำนวณเมื่อเลือกหมวดนี้ในรายการ",
            )}
          </p>
          {error && (
            <p className="error-message full" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions full">
            {onDelete && (
              <button
                type="button"
                className="text-button negative transaction-delete"
                onClick={() => {
                  setDeleting(true);
                  setError("");
                }}
              >
                <Icon name="trash" size={16} />
                {tr("ลบหมวดหมู่")}
              </button>
            )}
            <button type="button" className="button secondary" onClick={onClose}>
              {tr("ยกเลิก")}
            </button>
            <button type="submit" className="button primary">
              {tr("บันทึกหมวดหมู่")}
            </button>
          </div>
          {category?.id === "uncategorized" && (
            <p className="footnote full">
              {tr("หมวดสำรองนี้ใช้กับรายการที่ยังไม่จัดหมวด จึงลบไม่ได้")}
            </p>
          )}
        </form>
      )}
    </Modal>
  );
}

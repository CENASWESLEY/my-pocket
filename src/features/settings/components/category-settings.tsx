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
  saveCategory,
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
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Category | "new" | null>(null);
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
        <button className="button primary" onClick={() => setEditing("new")}>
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
        {visible.map((c) => (
          <div key={c.id} className="category-settings-item">
            <span className="category-icon" style={{ background: `${c.color}1a`, color: c.color }}>
              <Icon name={c.icon} size={18} />
            </span>
            <div className="category-settings-name">
              <strong>{categoryLabel(c)}</strong>
              <small>{tr(KIND_LABELS[c.kind])}</small>
            </div>
            <button
              className="icon-button"
              aria-label={tr("แก้ไขหมวดหมู่") + " " + categoryLabel(c)}
              onClick={() => setEditing(c)}
            >
              <Icon name="edit" size={16} />
            </button>
          </div>
        ))}
      </div>
      {!visible.length && <p className="empty-state">{tr("ไม่พบหมวดหมู่")}</p>}
      <p className="footnote">{tr("หมวดหมู่บันทึกพร้อมข้อมูลของคุณ และรวมอยู่ในไฟล์สำรอง JSON")}</p>
      {editing && (
        <CategoryEditor
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={(category) => {
            const saved = onSave(saveCategory(state, category));
            if (saved) setEditing(null);
            return saved;
          }}
        />
      )}
    </section>
  );
}

function CategoryEditor({
  category,
  onClose,
  onSave,
}: {
  category?: Category;
  onClose: () => void;
  onSave: (category: Category) => boolean;
}) {
  const [draft, setDraft] = useState<Category>(
    () =>
      category ?? {
        id: `custom-${crypto.randomUUID()}`,
        label: "",
        labelEn: "",
        color: "#8b7cf8",
        icon: "wallet",
        kind: "expense",
      },
  );
  const [error, setError] = useState("");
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
    } catch {
      setError(tr("กรุณาตรวจชื่อหมวดหมู่ ชื่อต้องไม่ว่างหรือซ้ำกับหมวดอื่น"));
    }
  }
  return (
    <Modal title={tr(category ? "แก้ไขหมวดหมู่" : "เพิ่มหมวดหมู่")} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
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
          {category ? (
            <input readOnly value={tr(KIND_LABELS[draft.kind])} />
          ) : (
            <DownSelect
              label={tr("ประเภทหมวดหมู่")}
              value={draft.kind}
              options={Object.entries(KIND_LABELS).map(([value, label]) => ({
                value,
                label: tr(label),
              }))}
              onChange={(kind) => setDraft({ ...draft, kind: kind as TransactionKind })}
            />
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
              ? "ชื่อ สี และไอคอนจะเปลี่ยนในทุกรายการที่ใช้หมวดนี้ ประเภทเดิมคงไว้เพื่อรักษาการคำนวณ"
              : "ประเภทใช้กำหนดการคำนวณเมื่อเลือกหมวดนี้ในรายการ",
          )}
        </p>
        {error && (
          <p className="error-message full" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions full">
          <button type="button" className="button secondary" onClick={onClose}>
            {tr("ยกเลิก")}
          </button>
          <button type="submit" className="button primary">
            {tr("บันทึกหมวดหมู่")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

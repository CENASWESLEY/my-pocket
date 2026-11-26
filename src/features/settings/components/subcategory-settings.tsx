"use client";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { DownSelect } from "@/components/ui/down-select";
import { useCategories } from "@/features/finance/components/category-provider";
import { categoryLabel } from "@/features/finance/services/categories";
import type { Category } from "@/features/finance/types";
import { tr } from "@/lib/i18n";

/** A separate management surface, backed by the same shared category catalog. */
export function SubcategorySettings({
  onAdd,
  onEdit,
}: {
  onAdd: (parentId: string) => void;
  onEdit: (category: Category) => void;
}) {
  const catalog = useCategories();
  const [query, setQuery] = useState("");
  const [parentId, setParentId] = useState("all");
  const roots = catalog.filter((category) => !category.parentId);
  const selectedParent = roots.some((c) => c.id === parentId) ? parentId : "all";
  const visible = catalog.filter(
    (category) =>
      category.parentId &&
      (selectedParent === "all" || category.parentId === selectedParent) &&
      `${category.label} ${category.labelEn ?? ""} ${categoryLabel(category)} ${categoryLabel(roots.find((c) => c.id === category.parentId)!)}`
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  const addParent =
    selectedParent !== "all"
      ? selectedParent
      : (roots.find((c) => c.id === "shopping")?.id ?? roots[0]?.id);
  return (
    <section
      className="panel supplemental-category-settings"
      aria-labelledby="supplemental-category-title"
    >
      <div className="panel-heading">
        <div>
          <h2 id="supplemental-category-title">{tr("หมวดหมู่รายการเสริม")}</h2>
          <p>{tr("แยกรายละเอียดเพิ่มเติมของหมวดหลัก ใช้ร่วมกันทั้งเว็บ")}</p>
        </div>
        <button
          type="button"
          className="button primary"
          disabled={!addParent}
          onClick={() => addParent && onAdd(addParent)}
        >
          <Icon name="plus" size={16} />
          {tr("เพิ่มหมวดรายการเสริม")}
        </button>
      </div>
      <div className="supplemental-category-controls">
        <label className="search-field">
          <Icon name="search" size={18} />
          <input
            aria-label={tr("ค้นหาหมวดรายการเสริม")}
            placeholder={tr("ค้นหาหมวดรายการเสริม")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <DownSelect
          label={tr("หมวดหลักของรายการเสริม")}
          value={selectedParent}
          onChange={setParentId}
          options={[
            { value: "all", label: tr("ทุกหมวดหลัก") },
            ...roots.map((category) => ({ value: category.id, label: categoryLabel(category) })),
          ]}
        />
      </div>
      <div className="supplemental-category-list">
        {visible.map((category) => (
          <div className="category-settings-item" key={category.id}>
            <span
              className="category-icon"
              style={{ background: category.color + "1a", color: category.color }}
            >
              <Icon name={category.icon} size={18} />
            </span>
            <div className="category-settings-name">
              <strong>{categoryLabel(category)}</strong>
              <small>{categoryLabel(roots.find((c) => c.id === category.parentId)!)}</small>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label={tr("แก้ไขหมวดรายการเสริม") + " " + categoryLabel(category)}
              onClick={() => onEdit(category)}
            >
              <Icon name="edit" size={16} />
            </button>
          </div>
        ))}
      </div>
      {!visible.length && <p className="empty-state">{tr("ไม่พบหมวดรายการเสริม")}</p>}
    </section>
  );
}

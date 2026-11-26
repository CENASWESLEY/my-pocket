"use client";
import { DownSelect } from "@/components/ui/down-select";
import { useCategories } from "./category-provider";
import { categoryLabel } from "../services/categories";
import type { Category } from "../types";
import { tr } from "@/lib/i18n";

/** One stable leaf ID; the optional second control never creates a second transaction. */
export function CategoryPicker({
  value,
  onChange,
  disabledCategory,
  rootLabel = "หมวดหมู่",
  childLabel = "หมวดย่อย",
  allowEmpty = false,
  className,
  childClassName,
}: {
  value: string;
  onChange: (id: string) => void;
  disabledCategory?: (category: Category) => boolean;
  rootLabel?: string;
  childLabel?: string;
  allowEmpty?: boolean;
  className?: string;
  childClassName?: string;
}) {
  const categories = useCategories();
  const selected = categories.find((c) => c.id === value);
  const rootId = selected?.parentId ?? selected?.id ?? "";
  const children = categories.filter((c) => c.parentId === rootId);
  return (
    <>
      <label className={className}>
        {tr(rootLabel)}
        <DownSelect
          label={tr(rootLabel)}
          value={rootId}
          onChange={onChange}
          options={[
            ...(allowEmpty ? [{ value: "", label: tr("เลือกหมวดหมู่") }] : []),
            ...categories
              .filter((c) => !c.parentId)
              .map((c) => ({
                value: c.id,
                label: categoryLabel(c),
                disabled: disabledCategory?.(c),
              })),
          ]}
        />
      </label>
      {!!children.length && (
        <label className={childClassName ?? className}>
          {tr(childLabel)}
          <DownSelect
            label={tr(childLabel)}
            value={value}
            onChange={onChange}
            options={[
              { value: rootId, label: tr("ยังไม่แยกหมวดย่อย") },
              ...children.map((c) => ({
                value: c.id,
                label: categoryLabel(c),
                disabled: disabledCategory?.(c),
              })),
            ]}
          />
        </label>
      )}
    </>
  );
}

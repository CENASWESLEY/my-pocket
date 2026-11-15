"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { Category } from "../types";
import { DEFAULT_CATEGORIES } from "../config";

const CategoryContext = createContext<readonly Category[]>(DEFAULT_CATEGORIES);
export function CategoryProvider({
  categories,
  children,
}: {
  categories: readonly Category[];
  children: ReactNode;
}) {
  return <CategoryContext value={categories}>{children}</CategoryContext>;
}
export function useCategories() {
  return useContext(CategoryContext);
}

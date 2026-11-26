"use client";

import { useCallback, useEffect, useState } from "react";
import { createDemoState } from "../data/demo";
import { loadFinanceState, saveFinanceState } from "../services/repository";
import type { FinanceState } from "../types";
import { applyScbCategories } from "@/features/import/services/scb";
import { classifyBrokerTransfers } from "@/features/investments/services/broker";
import { normalizeLegacyUsdLedger } from "@/features/investments/services/usd-report";
import { normalizeCategoryReferences, migrateCategoryHierarchy } from "../services/categories";
import { markScbCounterparts } from "@/features/accounts/services/kkp";

function normalizeInvestmentCurrency(state: FinanceState): FinanceState {
  const ledger = state.investmentLedger;
  if (!ledger) return state;
  const next = normalizeLegacyUsdLedger(ledger);
  if (next === ledger) return state;
  // Keep one recoverable original before correcting legacy labels. A failed backup aborts the write.
  const key = "markpocket.before-usd-migration.v1";
  if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
  return { ...state, investmentLedger: next };
}

/** Hydrate local records and apply requested automatic categories without replacing manual decisions. */
export function useFinance() {
  const [state, setState] = useState<FinanceState>(() =>
    migrateCategoryHierarchy(createDemoState()),
  );
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    try {
      const stored = loadFinanceState();
      if (stored) {
        setState(stored);
        const classified = normalizeCategoryReferences(
          markScbCounterparts(
            classifyBrokerTransfers(
              applyScbCategories(normalizeInvestmentCurrency(migrateCategoryHierarchy(stored))),
            ),
          ),
        );
        if (classified !== stored) {
          try {
            saveFinanceState(classified);
            setState(classified);
          } catch {
            setStorageError(
              "อัปเดตหมวดอัตโนมัติไม่ได้ ข้อมูลเดิมยังอยู่ กรุณาสำรอง JSON แล้วตรวจพื้นที่จัดเก็บ",
            );
          }
        }
      }
    } catch {
      setStorageError(
        "อ่านข้อมูลในเครื่องไม่ได้ ข้อมูลเดิมยังไม่ถูกเขียนทับ คุณสามารถกู้คืนจากไฟล์สำรองได้",
      );
    }
    setReady(true);
  }, []);

  /** Commit one validated aggregate; preserve the current state when persistence fails. */
  const update = useCallback((next: FinanceState) => {
    try {
      const classified = normalizeCategoryReferences(
        markScbCounterparts(
          classifyBrokerTransfers(
            applyScbCategories(normalizeInvestmentCurrency(migrateCategoryHierarchy(next))),
          ),
        ),
      );
      saveFinanceState(classified);
      setState(classified);
      setStorageError("");
      return true;
    } catch {
      setStorageError("บันทึกไม่ได้ พื้นที่จัดเก็บอาจเต็มหรือถูกปิดกั้น กรุณาส่งออกไฟล์สำรองก่อน");
      return false;
    }
  }, []);

  return { state, ready, update, storageError };
}

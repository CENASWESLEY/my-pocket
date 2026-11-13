"use client";

import { useCallback, useEffect, useState } from "react";
import { createDemoState } from "../data/demo";
import { loadFinanceState, saveFinanceState } from "../services/repository";
import type { FinanceState } from "../types";
import { applyScbCategories } from "@/features/import/services/scb";
import { classifyBrokerTransfers } from "@/features/investments/services/broker";

/** Hydrate local records and apply requested automatic categories without replacing manual decisions. */
export function useFinance() {
  const [state, setState] = useState<FinanceState>(createDemoState);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    try {
      const stored = loadFinanceState();
      if (stored) {
        setState(stored);
        const classified = classifyBrokerTransfers(applyScbCategories(stored));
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
      const classified = classifyBrokerTransfers(applyScbCategories(next));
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

import type { InvestmentLedger } from "../types";
import { validIsoDate } from "@/features/finance/services/csv";
export function isReferenceFx(
  value: unknown,
): value is NonNullable<InvestmentLedger["referenceFx"]> {
  if (!value || typeof value !== "object") return false;
  const q = value as NonNullable<InvestmentLedger["referenceFx"]>;
  return (
    Number.isFinite(q.usdThb) &&
    q.usdThb > 0 &&
    q.usdThb < 1e6 &&
    typeof q.date === "string" &&
    validIsoDate(q.date) &&
    q.source === "ECB via Frankfurter" &&
    typeof q.fetchedAt === "string" &&
    Number.isFinite(Date.parse(q.fetchedAt))
  );
}

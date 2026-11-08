import type { FinanceState, Transaction } from "../types";
import { ACCOUNT_ID } from "../config";

/** Build stable representative transactions, never presented as actual bank records. */
function createDemoTransactions(): Transaction[] {
  const items: Transaction[] = [];
  for (let month = 5; month <= 10; month++) {
    const key = `2026-${String(month).padStart(2, "0")}`;
    const rows: [number, string, number, Transaction["kind"], string][] = [
      [1, "เงินเดือนประจำ", 60000, "income", "salary"],
      [2, "ค่าเช่าคอนโด", 12000, "expense", "housing"],
      [3, "อินเทอร์เน็ตบ้าน AIS Fibre", 699, "expense", "bills"],
      [4, "ลงทุนกองทุนรวมรายเดือน", 15000, "investment", "investment"],
      [5, "Tops — ของใช้ประจำเดือน", 1850 + month * 10, "expense", "shopping"],
      [6, "BTS เติมเที่ยวเดินทาง", 1200, "expense", "transport"],
      [8, "ร้านกาแฟประจำ", 180, "expense", "food"],
      [10, "ค่าไฟฟ้า MEA", 1430 + month * 20, "expense", "bills"],
      [12, "ร้านอาหาร — มื้อเย็น", 890, "expense", "food"],
      [14, "ประกันสุขภาพ", 1800, "expense", "health"],
      [16, "Netflix รายเดือน", 419, "expense", "bills"],
      [18, "Grab — เดินทาง", 265, "expense", "transport"],
      [20, "ซื้อของออนไลน์", 1290 + month * 25, "expense", "shopping"],
      [22, "อาหารและของสด", 2180, "expense", "food"],
      [24, "โอนเงินระหว่างบัญชีตัวเอง", 5000, "transfer", "transfer"],
      [26, "หนังสือและเวลาส่วนตัว", 680, "expense", "leisure"],
      [28, "พร้อมเพย์ — ร้านอาหาร", 350, "expense", "uncategorized"],
      [30, "ร้านอาหารกับเพื่อน", 780, "expense", "food"],
    ];
    for (const [index, row] of rows.entries()) {
      const [day, description, amount, kind, categoryId] = row;
      const date = `${key}-${String(Math.min(day, month === 6 || month === 9 ? 30 : 31)).padStart(2, "0")}`;
      items.push({
        id: `demo-${month}-${index}`,
        date,
        description,
        amount: amount * 100,
        kind,
        categoryId,
        note: "",
        reviewed: categoryId !== "uncategorized",
        accountId: ACCOUNT_ID,
        source: "demo",
      });
    }
  }
  return items;
}

/** Create a fresh aggregate so resetting never mutates the original fixtures. */
export function createDemoState(): FinanceState {
  return {
    version: 1,
    mode: "demo",
    salary: 6000000,
    openingBalance: 2000000,
    transactions: createDemoTransactions(),
    rules: [],
    accounts: [
      {
        id: "scb-main",
        provider: "scb",
        name: "SCB",
        number: "000-000000-0",
        snapshot: { balance: 12000000, asOf: "2026-10-31", estimated: true },
      },
      {
        id: "dime-main",
        provider: "dime",
        name: "Dime",
        number: "000-000001-0",
        snapshot: { balance: 28000000, asOf: "2026-10-31", estimated: true },
      },
    ],
    allocations: [
      {
        id: "fixed",
        label: "ค่าใช้จ่ายคงที่",
        percent: 30,
        color: "#1bad9e",
        categoryIds: ["housing", "bills", "health"],
      },
      {
        id: "daily",
        label: "ใช้ชีวิตประจำวัน",
        percent: 20,
        color: "#51c2d9",
        categoryIds: ["food", "shopping", "transport", "leisure"],
      },
      { id: "invest", label: "ลงทุน", percent: 25, color: "#9e7aef", categoryIds: ["investment"] },
      {
        id: "save",
        label: "ออมเพื่อเป้าหมาย",
        percent: 15,
        color: "#f197a5",
        categoryIds: ["savings"],
      },
      { id: "buffer", label: "เงินเผื่อเหลือ", percent: 10, color: "#d0b4f5", categoryIds: [] },
    ],
    goals: [
      {
        id: "emergency",
        name: "เงินสำรองฉุกเฉิน",
        target: 18000000,
        saved: 10800000,
        deadline: "2027-06-30",
        color: "#9e7aef",
        icon: "shield",
      },
      {
        id: "travel",
        name: "ทริปที่อยากไป",
        target: 6000000,
        saved: 2250000,
        deadline: "2027-04-30",
        color: "#52b7c8",
        icon: "plane",
      },
      {
        id: "home",
        name: "พื้นที่ของตัวเอง",
        target: 50000000,
        saved: 8500000,
        deadline: "2029-12-31",
        color: "#ed9daa",
        icon: "home",
      },
    ],
    holdings: [
      {
        id: "fund",
        name: "กองทุนหุ้นโลก (ตัวอย่าง)",
        symbol: "GLOBAL",
        assetClass: "กองทุนรวม",
        cost: 15000000,
        value: 16350000,
        updatedAt: "2026-10-31",
        color: "#9e7aef",
      },
      {
        id: "bond",
        name: "กองทุนตราสารหนี้ (ตัวอย่าง)",
        symbol: "BOND",
        assetClass: "ตราสารหนี้",
        cost: 6000000,
        value: 6160000,
        updatedAt: "2026-10-31",
        color: "#51c2d9",
      },
      {
        id: "gold",
        name: "ทองคำ (ตัวอย่าง)",
        symbol: "GOLD",
        assetClass: "ทองคำ",
        cost: 4000000,
        value: 4320000,
        updatedAt: "2026-10-31",
        color: "#edb56f",
      },
    ],
  };
}

/** Start an empty personal workspace without leaking demonstration portfolio values. */
export function createEmptyState(): FinanceState {
  const demo = createDemoState();
  return {
    ...demo,
    mode: "personal",
    accounts: [],
    transactions: [],
    salary: 0,
    openingBalance: 0,
    goals: [],
    holdings: [],
    rules: [],
  };
}

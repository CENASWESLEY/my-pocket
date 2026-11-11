import assert from "node:assert/strict";
import test from "node:test";
import { getLanguage, setUiLanguage, tr, uiLocale, yearOffset } from "@/lib/i18n";
import { money, monthLabel } from "@/lib/format";
import dictionary from "@/lib/locales/en.json";
import patterns from "@/lib/locales/patterns.json";

test("English covers UI messages and parameterized labels without changing transaction data", () => {
  setUiLanguage("en");
  for (const [th, en] of Object.entries(dictionary)) {
    assert.equal(tr(th), en, th);
    assert.doesNotMatch(en, /[\u0e00-\u0e7f]/);
  }
  for (const p of patterns) {
    const value = p.parts.join("123");
    const expected = p.en.replace(/\{\d+\}/g, "123");
    assert.equal(tr(value), expected, value);
  }
  const data = { description: "โอนให้บุคคลตามไฟล์จริง", amount: 15000 };
  assert.equal(tr(data), data);
  assert.equal(tr(data.description), data.description);
  assert.deepEqual(tr(["เงินเข้า", 15000, false]), ["Inflow", 15000, false]);
  assert.equal(getLanguage(), "en");
  assert.equal(uiLocale(), "en-GB");
  assert.equal(yearOffset(), 0);
  assert.match(monthLabel("2026-10"), /October 2026/);
  assert.match(money(15000), /150/);
  setUiLanguage("th");
});
test("Thai labels and Buddhist years return when switching back", () => {
  setUiLanguage("th");
  assert.equal(tr("เงินเข้า"), "เงินเข้า");
  assert.equal(tr("Calendar"), "ปฏิทิน");
  assert.equal(tr("My personal space"), "พื้นที่ส่วนตัวของฉัน");
  assert.equal(tr("Imported 2 SCB files and 15 transactions"), "นำเข้า SCB 2 ไฟล์ 15 รายการแล้ว");
  assert.equal(yearOffset(), 543);
  assert.match(monthLabel("2026-10"), /2569/);
});

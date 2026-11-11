import english from "./locales/en.json";
import messagePatterns from "./locales/patterns.json";

export type Language = "th" | "en";
export const LANGUAGE_KEY = "markpocket.language.v1";
let language: Language = "th";
export function getLanguage(): Language {
  return language;
}
export function setUiLanguage(next: Language) {
  language = next;
}
export function uiLocale() {
  return language === "th" ? "th-TH" : "en-GB";
}
export function yearOffset() {
  return language === "th" ? 543 : 0;
}
const dictionary: Record<string, string> = english;
const reverse = new Map(Object.entries(dictionary).map(([th, en]) => [en, th]));
const thaiDefaults: Record<string, string> = {
  "My personal space": "พื้นที่ส่วนตัวของฉัน",
  Calendar: "ปฏิทิน",
  Month: "เดือน",
  Buy: "ซื้อ",
  Sell: "ขาย",
  Deposit: "ฝากเงิน",
  Withdraw: "ถอนเงิน",
  Dividend: "ปันผล",
  Opening: "หุ้นยกมา",
};
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = [...messagePatterns]
  .sort((a, b) => b.parts.join("").length - a.parts.join("").length)
  .map((p) => ({
    ...p,
    regex: new RegExp("^" + p.parts.map(escape).join("([\\s\\S]+?)") + "$"),
    reverseRegex: new RegExp(
      "^" +
        p.en
          .split(/\{\d+\}/)
          .map(escape)
          .join("([\\s\\S]+?)") +
        "$",
    ),
    reverseIndices: [...p.en.matchAll(/\{(\d+)\}/g)].map((match) => Number(match[1])),
  }));

/** Translate UI messages only. Unknown strings, including imported descriptions, stay intact. */
export function translateMessage(value: string): string {
  const key = value.replace(/\s+/g, " ").trim();
  if (!key) return value;
  if (language === "th" && dictionary[key] !== undefined) return value;
  let translated: string | undefined;
  if (language === "th") translated = thaiDefaults[key] ?? reverse.get(key);
  else translated = dictionary[key];
  if (translated !== undefined) return value.replace(value.trim(), translated);
  if (language === "en") {
    for (const pattern of patterns) {
      const found = pattern.regex.exec(value) ?? pattern.regex.exec(key);
      if (found)
        return pattern.en.replace(/\{(\d+)\}/g, (_, i) => {
          const argument = found[Number(i) + 1] ?? "";
          return dictionary[argument] ?? argument;
        });
    }
  }
  if (language === "th") {
    for (const pattern of patterns) {
      const match = pattern.reverseRegex.exec(value);
      if (match) {
        const args: string[] = [];
        pattern.reverseIndices.forEach((index, i) => {
          args[index] = match[i + 1];
        });
        return pattern.parts.map((part, i) => part + (args[i] ?? "")).join("");
      }
    }
  }
  return value;
}

/** Keep React elements, numbers, events and data objects unchanged at presentation boundaries. */
export function tr<T>(value: T): T {
  if (typeof value === "string") return translateMessage(value) as T;
  if (Array.isArray(value)) return value.map((item) => tr(item)) as T;
  return value;
}

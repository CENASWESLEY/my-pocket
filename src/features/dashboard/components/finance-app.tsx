"use client";
import { tr, yearOffset, LANGUAGE_KEY, setUiLanguage, type Language } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { NAVIGATION, THEME_KEY, GLASS_KEY, DEMO_MONTH } from "@/features/finance/config";
import { createEmptyState } from "@/features/finance/data/demo";
import { useFinance } from "@/features/finance/hooks/use-finance";
import {
  dailyBalances,
  selectPeriod,
  summarize,
  externalCashflow,
} from "@/features/finance/services/calculations";
import type {
  FinanceState,
  Period,
  Section,
  Theme,
  Transaction,
  StatementRecord,
} from "@/features/finance/types";
import { money, monthLabel } from "@/lib/format";
import { TransactionList } from "@/features/transactions/components/transaction-list";
import { TransactionEditor } from "@/features/transactions/components/transaction-editor";
import { AllocationPanel } from "@/features/budget/components/allocation-panel";
import { BudgetEditor } from "@/features/budget/components/budget-editor";
import { GoalsWorkspace } from "@/features/goals/components/goals-workspace";
import { InvestmentWorkspace } from "@/features/investments/components/stock-workspace";
import { ImportWorkspace } from "@/features/import/components/import-workspace";
import { SettingsWorkspace } from "@/features/settings/components/settings-workspace";
import { AnalyticsWorkspace } from "@/features/analytics/components/analytics-workspace";
import { AccountsWorkspace } from "@/features/accounts/components/accounts-workspace";
import { OverviewChart } from "./overview-chart";
import { StatementReport } from "@/features/import/components/statement-report";
import { PeriodSelector } from "./period-selector";
const SECTION_TITLES: Record<
  Section,
  {
    title: string;
    description: string;
  }
> = {
  overview: {
    title: tr("เงินของคุณ ไปที่ไหนบ้าง"),
    description: tr("มองภาพรวมให้ชัด แล้ววางแผนในแบบของคุณ"),
  },
  accounts: {
    title: tr("บัญชีของฉัน"),
    description: tr("เงินในธนาคารและบัญชีลงทุน มองเห็นในที่เดียว"),
  },
  transactions: {
    title: tr("ทุกรายการ มีเรื่องราว"),
    description: tr("ตรวจทาน จัดหมวด และบันทึกรายละเอียดที่สำคัญ"),
  },
  analytics: {
    title: tr("เข้าใจเงิน เข้าใจตัวเอง"),
    description: tr("เห็นพฤติกรรมวันนี้ เพื่อวางแผนวันข้างหน้า"),
  },
  budget: {
    title: tr("ให้เงินทุกส่วน มีหน้าที่"),
    description: tr("แผนของคุณ เปลี่ยนได้ตามจังหวะชีวิต"),
  },
  goals: {
    title: tr("เก็บวันนี้ เพื่อวันของคุณ"),
    description: tr("เป้าหมายเล็กหรือใหญ่ เริ่มจากก้าวต่อไป"),
  },
  investments: {
    title: tr("มองพอร์ต ในภาพเดียว"),
    description: tr("แยกเงินต้น มูลค่า และเงินลงทุนให้ชัดเจน"),
  },
  import: { title: tr("นำเข้าข้อมูล"), description: tr("เริ่มจากไฟล์ แล้วตรวจทานก่อนบันทึก") },
  settings: {
    title: tr("จัดพื้นที่ ให้เป็นของคุณ"),
    description: tr("สำรองข้อมูลและปรับการใช้งานได้ที่นี่"),
  },
};
function Brand() {
  return (
    <span className="markpocket-wordmark" aria-label={tr("MarkPocket \u00B7 เงินของมาร์ค")}>
      <span>{tr("Mark")}</span>
      <span>
        {tr("Pocket")}
        <svg viewBox="0 0 34 12" aria-hidden="true">
          <path d="M2 1v3c0 9 30 9 30 0V1" />
        </svg>
      </span>
    </span>
  );
}
/** Compose feature modules; presentation state stays separate from finance records. */
export function FinanceApp() {
  const [language, setLanguage] = useState<Language>("th");
  const [languageReady, setLanguageReady] = useState(false);
  function changeLanguage(next: Language) {
    setUiLanguage(next);
    setLanguage(next);
  }
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_KEY);
      if (saved === "en" || saved === "th") changeLanguage(saved);
    } catch {
      /* Language can still be changed without storage. */
    }
    setLanguageReady(true);
  }, []);
  useEffect(() => {
    if (!languageReady) return;
    document.documentElement.lang = language;
    document.title = language === "en" ? "MarkPocket — Mark's money" : "MarkPocket — เงินของมาร์ค";
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      /* Optional preference. */
    }
  }, [language, languageReady]);
  const { state, ready, update, storageError } = useFinance();
  const [section, setSection] = useState<Section>("overview"),
    [theme, setTheme] = useState<Theme>("light"),
    [glass, setGlass] = useState(false),
    [appearanceReady, setAppearanceReady] = useState(false),
    [hidden, setHidden] = useState(false),
    [moreOpen, setMoreOpen] = useState(false);
  const [period, setPeriod] = useState<Period>({ mode: "month", month: DEMO_MONTH });
  const periodInitialized = useRef(false);
  const [editing, setEditing] = useState<Transaction | null>(null),
    [budgetOpen, setBudgetOpen] = useState(false),
    [toast, setToast] = useState("");
  const transactions = useMemo(
    () => selectPeriod(state.transactions, period),
    [state.transactions, period],
  );
  const monthlyTransactions = useMemo(
    () => selectPeriod(state.transactions, { mode: "month", month: period.month }),
    [state.transactions, period.month],
  );
  const summary = useMemo(() => summarize(transactions), [transactions]);
  const flows = useMemo(() => externalCashflow(transactions), [transactions]);
  const chart = useMemo(() => dailyBalances(state, period), [state, period]);
  const latest = [...state.transactions].sort((a, b) => b.date.localeCompare(a.date))[0]?.date;
  // Hydrate into the latest actual data month once, without resetting user filters after edits.
  useEffect(() => {
    if (!ready || periodInitialized.current) return;
    periodInitialized.current = true;
    if (latest)
      setPeriod((current) => ({
        ...current,
        month: latest.slice(0, 7),
        mode: state.statements?.length ? "all" : "month",
      }));
  }, [ready, latest, state.statements]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      setGlass(localStorage.getItem(GLASS_KEY) === "true");
      setTheme(
        saved === "dark" || saved === "light"
          ? saved
          : matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light",
      );
    } catch {
      /* Browsing remains usable when appearance preferences cannot persist. */
    }
    setAppearanceReady(true);
    /** Restore safe hash navigation on refresh and browser Back. */
    function readHash() {
      const hash = location.hash.slice(1);
      if ([...NAVIGATION.map((item) => item.id), "settings"].includes(hash as Section))
        setSection(hash as Section);
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  useEffect(() => {
    if (!appearanceReady) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* No financial data is affected by theme storage failure. */
    }
  }, [theme, appearanceReady]);
  useEffect(() => {
    if (!appearanceReady) return;
    document.documentElement.dataset.glass = String(glass);
    try {
      localStorage.setItem(GLASS_KEY, String(glass));
    } catch {
      /* Appearance remains usable without browser storage. */
    }
  }, [glass, appearanceReady]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  /** Navigate through browser-visible locations and close the small-screen menu. */
  function navigate(next: Section) {
    setSection(next);
    setMoreOpen(false);
    location.hash = next;
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  /** Persist an aggregate and announce success only after browser storage succeeds. */
  function commit(next: FinanceState, message = tr("บันทึกข้อมูลแล้ว")): boolean {
    const saved = update(next);
    if (saved) setToast(message);
    return saved;
  }
  /** Save a user correction and optionally remember an exact-description rule. */
  function saveTransaction(transaction: Transaction, remember: boolean) {
    const rules = remember
      ? [
          ...state.rules.filter(
            (rule) => rule.description.toLowerCase() !== transaction.description.toLowerCase(),
          ),
          {
            description: transaction.description,
            categoryId: transaction.categoryId,
            kind: transaction.kind,
          },
        ]
      : state.rules;
    if (
      commit(
        {
          ...state,
          rules,
          transactions: state.transactions.map((item) =>
            item.id === transaction.id ? transaction : item,
          ),
        },
        tr("แก้ไขรายการและอัปเดตยอดรวมแล้ว"),
      )
    )
      setEditing(null);
  }
  /** Import into personal data only; demonstration transactions and assets never mix in. */
  function importTransactions(items: Transaction[]) {
    const base =
      state.mode === "demo"
        ? { ...createEmptyState(), investmentLedger: state.investmentLedger }
        : state;
    if (
      commit(
        { ...base, transactions: [...base.transactions, ...items] },
        tr(`นำเข้า ${items.length} รายการแล้ว`),
      )
    ) {
      setPeriod({
        mode: "month",
        month:
          [...items].sort((a, b) => b.date.localeCompare(a.date))[0]?.date.slice(0, 7) ??
          period.month,
      });
      navigate("transactions");
    }
  }
  /** Update the salary plan only after its form passes financial validation. */
  function saveBudget(next: FinanceState) {
    if (commit(next, tr("บันทึกแผนแบ่งเงินเดือนแล้ว"))) setBudgetOpen(false);
  }
  /** Commit fully reconciled SCB files into a clean personal workspace. */
  function importStatements(items: Transaction[], statements: StatementRecord[]) {
    const base =
      state.mode === "demo"
        ? { ...createEmptyState(), investmentLedger: state.investmentLedger }
        : state;
    const combined = [...(base.statements ?? []), ...statements].sort((a, b) =>
      a.periodStart.localeCompare(b.periodStart),
    );
    const next = {
      ...base,
      transactions: [...base.transactions, ...items],
      statements: combined,
      openingBalance: combined[0].openingBalance,
    };
    if (commit(next, tr(`นำเข้า SCB ${statements.length} ไฟล์ ${items.length} รายการแล้ว`))) {
      setPeriod({ mode: "all", month: combined.at(-1)!.periodEnd.slice(0, 7) });
      navigate("overview");
    }
  }
  const title = SECTION_TITLES[section];
  const showPeriod = ["overview", "transactions", "analytics", "budget"].includes(section);
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        {tr("ข้ามไปเนื้อหา")}
      </a>
      <aside className="sidebar">
        <a
          className="brand"
          href="#overview"
          onClick={() => navigate("overview")}
          aria-label={tr("MarkPocket ภาพรวม \u00B7 เงินของมาร์ค")}
        >
          <Brand />
        </a>
        <div className="workspace-label">{tr("พื้นที่การเงินของคุณ")}</div>
        <nav className="desktop-nav" aria-label={tr("เมนูหลัก")}>
          {tr(
            NAVIGATION.map((item) => (
              <button
                className={section === item.id ? "nav-item active" : "nav-item"}
                key={item.id}
                onClick={() => navigate(item.id)}
                aria-current={section === item.id ? "page" : undefined}
              >
                <Icon name={item.icon} />
                <span>{tr(item.label)}</span>
                {tr(
                  item.id === "transactions" &&
                    state.transactions.some((transaction) => !transaction.reviewed) && (
                      <span className="nav-dot" />
                    ),
                )}
              </button>
            )),
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-note">
            <Icon name="shield" size={18} />
            <div>
              <strong>{tr("พื้นที่ส่วนตัว")}</strong>
              <span>{tr("ข้อมูลเก็บในเบราว์เซอร์นี้")}</span>
            </div>
          </div>
          <button
            className={`nav-item ${section === "settings" ? "active" : ""}`}
            onClick={() => navigate("settings")}
          >
            <Icon name="settings" />
            <span>{tr("ตั้งค่าและสำรองข้อมูล")}</span>
          </button>
          <div className="profile">
            <span className="avatar">{tr("M")}</span>
            <div>
              <strong>{tr("My personal space")}</strong>
              <span>
                {tr(
                  state.mode === "demo" ? tr("กำลังลองข้อมูลตัวอย่าง") : tr("พื้นที่ข้อมูลของฉัน"),
                )}
              </span>
            </div>
            <Icon name="down" size={15} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <span>{tr("พื้นที่ส่วนตัว")}</span>
            <Icon name="right" size={14} />
            <strong>
              {tr(NAVIGATION.find((item) => item.id === section)?.label ?? tr("ตั้งค่า"))}
            </strong>
          </div>
          <a className="mobile-brand" href="#overview" onClick={() => navigate("overview")}>
            <Brand />
          </a>
          <div className="header-actions">
            <span className={`data-badge ${state.mode === "personal" ? "personal" : ""}`}>
              <span />
              {tr(
                state.mode === "demo"
                  ? state.investmentLedger?.entries.length
                    ? tr("พอร์ตจริง \u00B7 เงินสดตัวอย่าง")
                    : tr("ข้อมูลตัวอย่าง")
                  : tr("ข้อมูลของฉัน"),
              )}
            </span>
            <span className="header-divider" />
            <button
              className="language-toggle"
              onClick={() => changeLanguage(language === "th" ? "en" : "th")}
              aria-label={language === "th" ? "เปลี่ยนเป็นภาษาอังกฤษ" : "Switch to Thai"}
              title={language === "th" ? "English" : "Switch to Thai"}
            >
              {language.toUpperCase()}
            </button>
            <button
              className="glass-toggle"
              aria-label={tr("Liquid Glass")}
              aria-pressed={glass}
              title={tr(glass ? tr("ปิด Liquid Glass") : tr("เปิด Liquid Glass"))}
              onClick={() => setGlass(!glass)}
            >
              <Icon name="sparkles" size={18} />
              <span>{tr("Liquid Glass")}</span>
            </button>
            <button
              className="icon-button privacy-toggle"
              aria-label={tr(hidden ? tr("แสดงจำนวนเงิน") : tr("ซ่อนจำนวนเงิน"))}
              aria-pressed={hidden}
              onClick={() => setHidden(!hidden)}
            >
              <Icon name={hidden ? "eye-off" : "eye"} size={19} />
            </button>
            <button
              className="icon-button"
              aria-label={tr(
                theme === "light" ? tr("เปลี่ยนเป็นโหมดดำ") : tr("เปลี่ยนเป็นโหมดขาว"),
              )}
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              <Icon name={theme === "light" ? "moon" : "sun"} size={19} />
            </button>
            <span className="avatar small-avatar">{tr("M")}</span>
          </div>
        </header>
        <main id="main-content" className="main-content">
          <div className="page-heading">
            <div>
              <div className="date-eyebrow">
                {tr(
                  showPeriod
                    ? period.mode === "all"
                      ? tr("ข้อมูลทั้งหมดที่มี")
                      : period.mode === "year"
                        ? tr(`ปี ${Number(period.month.slice(0, 4)) + yearOffset()}`)
                        : monthLabel(period.month)
                    : tr("พื้นที่ของคุณ"),
                )}
              </div>
              <h1>{tr(title.title)}</h1>
              <p>{tr(title.description)}</p>
            </div>
            {tr(
              section !== "investments" && (
                <button
                  className="button primary import-action"
                  aria-label={tr("นำเข้า Statement")}
                  onClick={() => navigate("import")}
                >
                  <Icon name="upload" size={17} />
                  <span>{tr("นำเข้า Statement")}</span>
                </button>
              ),
            )}
          </div>
          {tr(
            showPeriod && (
              <PeriodSelector
                period={period}
                count={transactions.length}
                dates={[
                  ...state.transactions.map((item) => item.date),
                  ...(state.statements ?? []).flatMap((item) => [item.periodStart, item.periodEnd]),
                ]}
                onChange={setPeriod}
              />
            ),
          )}
          {tr(
            storageError && (
              <div className="error-message" role="alert">
                {tr(storageError)}
              </div>
            ),
          )}
          {tr(
            !ready ? (
              <div className="loading-state" role="status">
                {tr("กำลังเปิดพื้นที่การเงินของคุณ\u2026")}
              </div>
            ) : (
              <>
                {tr(
                  section === "overview" && (
                    <>
                      <div className="metrics">
                        <Metric
                          label="เงินเข้า · ไม่รวมโอนภายใน"
                          value={flows.externalIn}
                          hidden={hidden}
                          icon="incoming"
                          note={
                            state.statements?.length
                              ? tr("รับจากภายนอก ยังมีรายการรอจัดหมวด")
                              : tr("รายได้ในช่วงที่เลือก")
                          }
                          positive
                        />
                        <Metric
                          label="เงินออก · ไม่รวมโอนภายใน"
                          value={flows.externalOut}
                          hidden={hidden}
                          icon="outgoing"
                          tone="negative"
                          note={
                            state.statements?.length
                              ? tr("จ่ายออกภายนอก รวมลงทุนและรายการรอจัดหมวด")
                              : tr("รวมใช้จ่ายและลงทุน ไม่รวมย้ายเงินของตัวเอง")
                          }
                        />
                        <Metric
                          label={
                            state.statements?.length
                              ? tr("ยอดเงินสดท้ายช่วง")
                              : tr("จัดสรรลงทุนจริง")
                          }
                          value={
                            state.statements?.length
                              ? (chart.at(-1)?.balance ?? state.openingBalance)
                              : summary.investment
                          }
                          hidden={hidden}
                          icon="trending"
                          tone={state.statements?.length ? "closing-balance" : "negative"}
                          note={
                            state.statements?.length
                              ? tr("ตรวจเทียบยอดคงเหลือกับธนาคารแล้ว")
                              : tr("เงินที่เคลื่อนจากเงินสดไปลงทุน")
                          }
                        />
                        <Metric
                          label="เงินเหลือในช่วงนี้"
                          value={flows.externalNet}
                          hidden={hidden}
                          icon="wallet"
                          tone="remaining"
                          note={
                            state.statements?.length
                              ? tr("รับจากภายนอก \u2212 จ่ายภายนอก ไม่รวมโอนภายใน")
                              : tr("เงินเข้า \u2212 เงินออก ไม่รวมโอนภายใน")
                          }
                        />
                      </div>
                      <OverviewChart data={chart} transactions={transactions} hidden={hidden} />
                      {tr(
                        !!state.statements?.length && (
                          <div className="info-note">
                            <Icon name="help" />
                            <p>
                              {tr(
                                "หมวดทั้งหมดเป็นข้อเสนอเบื้องต้น \u00B7 เงินเข้าที่ยังไม่ทราบวัตถุประสงค์",
                              )}
                              {tr(" ")}
                              {tr(money(summary.unclassifiedIn, hidden, true))}
                              {tr(" \u00B7 เงินออกที่ยังไม่ทราบวัตถุประสงค์")}
                              {tr(" ")}
                              {tr(money(summary.unclassifiedOut, hidden, true))}
                              {tr(" \u00B7 ข้อมูลถึง")}
                              {tr(" ")}
                              {tr(state.statements.at(-1)?.periodEnd)}
                            </p>
                          </div>
                        ),
                      )}
                      {tr(
                        summary.pending > 0 && (
                          <button
                            className="review-callout"
                            onClick={() => navigate("transactions")}
                          >
                            <span className="review-icon">
                              <Icon name="sparkles" size={17} />
                            </span>
                            <span>
                              <strong>
                                {tr("อีก ")}
                                {tr(summary.pending)}
                                {tr(" รายการ รอคุณช่วยดู")}
                              </strong>
                              <small>{tr("ตรวจหมวดให้ถูก แล้วภาพรวมจะแม่นยำขึ้น")}</small>
                            </span>
                            <span className="review-link">
                              {tr("ตรวจรายการ ")}
                              <Icon name="right" size={16} />
                            </span>
                          </button>
                        ),
                      )}
                      {tr(
                        !!state.statements?.length && (
                          <StatementReport
                            cards
                            statements={state.statements}
                            transactions={state.transactions}
                            hidden={hidden}
                            onSelect={(month) => {
                              setPeriod({ mode: "month", month });
                              navigate("transactions");
                            }}
                          />
                        ),
                      )}
                    </>
                  ),
                )}
                {tr(
                  section === "accounts" && (
                    <AccountsWorkspace
                      state={state}
                      hidden={hidden}
                      onSave={(accounts) =>
                        commit({ ...state, accounts }, tr("บันทึกข้อมูลบัญชีแล้ว"))
                      }
                      onNavigate={navigate}
                      onEditTransaction={setEditing}
                    />
                  ),
                )}
                {tr(
                  section === "transactions" && (
                    <>
                      <div className="section-actions">
                        <p className="muted">{tr("เลือกดินสอเพื่อแก้รายการและเพิ่มโน้ต")}</p>
                        <button
                          className="button secondary"
                          onClick={() =>
                            setEditing({
                              id: crypto.randomUUID(),
                              date: `${period.month}-01`,
                              description: "",
                              amount: 0,
                              kind: "expense",
                              categoryId: "uncategorized",
                              note: "",
                              reviewed: false,
                              accountId: "manual",
                              source: "manual",
                            })
                          }
                        >
                          <Icon name="plus" size={16} />
                          {tr("เพิ่มรายการ")}
                        </button>
                      </div>
                      <TransactionList
                        groupByMonth={period.mode !== "month"}
                        transactions={transactions}
                        hidden={hidden}
                        onEdit={setEditing}
                      />
                    </>
                  ),
                )}
                {tr(
                  section === "analytics" && (
                    <AnalyticsWorkspace
                      period={period}
                      onMonthSelect={(month) => setPeriod({ mode: "month", month })}
                      onYearSelect={(year) =>
                        setPeriod((current) => ({
                          mode: current.mode === "all" ? "all" : "year",
                          month: `${year}-${current.month.slice(5, 7)}`,
                        }))
                      }
                      onEdit={setEditing}
                      transactions={transactions}
                      allTransactions={state.transactions}
                      coverageDates={(state.statements ?? []).flatMap((item) => [
                        item.periodStart,
                        item.periodEnd,
                      ])}
                      hidden={hidden}
                    />
                  ),
                )}
                {tr(
                  section === "budget" && (
                    <>
                      <div className="budget-layout">
                        <AllocationPanel
                          state={state}
                          transactions={monthlyTransactions}
                          hidden={hidden}
                          onEdit={() => setBudgetOpen(true)}
                          detailed
                        />
                        <section className="panel">
                          <div className="panel-heading">
                            <div>
                              <h2>{tr("ภาระที่ควรเตรียมไว้")}</h2>
                              <p>
                                {tr("รายการหมวดที่อยู่อาศัย บิล และสุขภาพ \u00B7 ")}
                                {tr(monthLabel(period.month))}
                              </p>
                            </div>
                            <Icon name="receipt" />
                          </div>
                          <div className="fixed-costs">
                            {tr(
                              monthlyTransactions
                                .filter(
                                  (item) =>
                                    item.kind === "expense" &&
                                    ["housing", "bills", "health"].includes(item.categoryId),
                                )
                                .map((item) => (
                                  <button key={item.id} onClick={() => setEditing(item)}>
                                    <span>
                                      {item.source === "demo"
                                        ? tr(item.description)
                                        : item.description}
                                    </span>
                                    <strong>{tr(money(item.amount, hidden))}</strong>
                                    <Icon name="edit" size={15} />
                                  </button>
                                )),
                            )}
                          </div>
                          <p className="source-note">
                            {tr(
                              "แผนนี้เป็นเป้าหมายการจัดสรร การกันเงินในแผนไม่ได้หมายความว่ามีการโอนเงินจริง",
                            )}
                          </p>
                        </section>
                      </div>
                    </>
                  ),
                )}
                {tr(
                  section === "goals" && (
                    <GoalsWorkspace
                      demo={state.mode === "demo"}
                      goals={state.goals}
                      hidden={hidden}
                      onSave={(goals) => commit({ ...state, goals }, tr("บันทึกเป้าหมายแล้ว"))}
                    />
                  ),
                )}
                {tr(
                  section === "investments" && (
                    <InvestmentWorkspace
                      ledger={state.investmentLedger}
                      transactions={state.transactions}
                      holdings={state.holdings}
                      hidden={hidden}
                      onSave={(investmentLedger) =>
                        commit({ ...state, investmentLedger }, tr("บันทึกพอร์ตลงทุนแล้ว"))
                      }
                      onSaveHoldings={(holdings) =>
                        commit({ ...state, holdings }, tr("บันทึกสินทรัพย์แล้ว"))
                      }
                    />
                  ),
                )}
                {tr(
                  section === "import" && (
                    <ImportWorkspace
                      state={state}
                      onImport={importTransactions}
                      onScbImport={importStatements}
                    />
                  ),
                )}
                {tr(
                  section === "settings" && <SettingsWorkspace state={state} onReplace={commit} />,
                )}
              </>
            ),
          )}
          <footer className="page-footer">
            <span>
              <Icon name="shield" size={14} />
              {tr(
                state.mode === "demo"
                  ? state.investmentLedger?.entries.length
                    ? tr("กระแสเงินสดตัวอย่าง \u00B7 พอร์ตลงทุนบันทึกในเบราว์เซอร์นี้")
                    : tr("ชุดข้อมูลตัวอย่าง \u00B7 ไม่เชื่อมบัญชีธนาคาร")
                  : tr("ข้อมูลในเบราว์เซอร์นี้ \u00B7 ไม่ซิงก์ข้ามอุปกรณ์"),
              )}
            </span>
            <span>
              {tr(latest ? tr(`ข้อมูลล่าสุด ${latest}`) : tr("ยังไม่มีรายการ"))}
              <span className="footer-separator">{tr("|")}</span>
              {tr("MarkPocket")}
            </span>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label={tr("เมนูมือถือ")}>
        {tr(
          (
            [
              ["overview", "home", tr("ภาพรวม")],
              ["accounts", "card", tr("บัญชี")],
              ["transactions", "list", tr("รายการ")],
              ["budget", "layers", tr("แผน")],
            ] as const
          ).map(([id, icon, label]) => (
            <button
              key={id}
              className={section === id ? "active" : ""}
              aria-current={section === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon name={icon} size={21} />
              <span>{tr(label)}</span>
            </button>
          )),
        )}
        <button
          className={
            moreOpen ||
            ["analytics", "goals", "investments", "import", "settings"].includes(section)
              ? "active"
              : ""
          }
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          <Icon name="more" size={23} />
          <span>{tr("เพิ่มเติม")}</span>
        </button>
      </nav>
      {tr(
        moreOpen && (
          <div className="mobile-more">
            <div className="mobile-more-heading">
              <strong>{tr("พื้นที่การเงินของคุณ")}</strong>
              <button
                className="icon-button"
                aria-label={tr("ปิดเมนูเพิ่มเติม")}
                onClick={() => setMoreOpen(false)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            {tr(
              [
                ...NAVIGATION.filter(
                  (item) => !["overview", "accounts", "transactions", "budget"].includes(item.id),
                ),
                { id: "settings" as const, label: tr("ตั้งค่าและสำรองข้อมูล"), icon: "settings" },
              ].map((item) => (
                <button key={item.id} onClick={() => navigate(item.id)}>
                  <Icon name={item.icon} />
                  <span>{tr(item.label)}</span>
                  <Icon name="right" size={16} />
                </button>
              )),
            )}
          </div>
        ),
      )}
      {tr(
        editing && (
          <TransactionEditor
            key={editing.id}
            transaction={editing}
            onSave={(transaction, remember) => {
              if (state.transactions.some((item) => item.id === transaction.id))
                saveTransaction(transaction, remember);
              else {
                const base = { ...state, transactions: [...state.transactions, transaction] };
                if (remember)
                  base.rules = [
                    ...base.rules,
                    {
                      description: transaction.description,
                      categoryId: transaction.categoryId,
                      kind: transaction.kind,
                    },
                  ];
                if (commit(base, tr("เพิ่มรายการแล้ว"))) setEditing(null);
              }
            }}
            onClose={() => setEditing(null)}
          />
        ),
      )}
      {tr(
        budgetOpen && (
          <BudgetEditor state={state} onSave={saveBudget} onClose={() => setBudgetOpen(false)} />
        ),
      )}
      {tr(
        toast && (
          <div className="toast" role="status">
            <Icon name="check" size={17} />
            {tr(toast)}
          </div>
        ),
      )}
    </div>
  );
}
/** Render an overview metric with an explicit accounting meaning. */
function Metric({
  label,
  value,
  hidden,
  icon,
  note,
  positive = false,
  tone,
}: {
  label: string;
  value: number;
  hidden: boolean;
  icon: string;
  note: string;
  positive?: boolean;
  tone?: "positive" | "negative" | "remaining" | "closing-balance";
}) {
  return (
    <div
      className={`metric ${tone === "remaining" || tone === "closing-balance" ? "metric-unframed" : ""}`}
    >
      <span>
        {tr(label)}
        <Icon name={icon} size={16} />
      </span>
      <strong className={tone ?? (positive ? "positive" : value < 0 ? "negative" : "")}>
        {tr(money(value, hidden, true))}
      </strong>
      <small>
        <i className={positive ? "metric-dot positive-dot" : "metric-dot"} />
        {tr(note)}
      </small>
    </div>
  );
}

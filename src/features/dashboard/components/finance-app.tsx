"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { NAVIGATION, THEME_KEY, DEMO_MONTH } from "@/features/finance/config";
import { createEmptyState } from "@/features/finance/data/demo";
import { useFinance } from "@/features/finance/hooks/use-finance";
import { dailyBalances, selectPeriod, summarize } from "@/features/finance/services/calculations";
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
import { CashflowChart } from "./charts";
import { StatementReport } from "@/features/import/components/statement-report";

const SECTION_TITLES: Record<Section, { title: string; description: string }> = {
  overview: {
    title: "เงินของคุณ ไปที่ไหนบ้าง",
    description: "มองภาพรวมให้ชัด แล้ววางแผนในแบบของคุณ",
  },
  accounts: {
    title: "บัญชีของฉัน",
    description: "เงินในธนาคารและบัญชีลงทุน มองเห็นในที่เดียว",
  },
  transactions: {
    title: "ทุกรายการ มีเรื่องราว",
    description: "ตรวจทาน จัดหมวด และบันทึกรายละเอียดที่สำคัญ",
  },
  analytics: {
    title: "เข้าใจเงิน เข้าใจตัวเอง",
    description: "เห็นพฤติกรรมวันนี้ เพื่อวางแผนวันข้างหน้า",
  },
  budget: { title: "ให้เงินทุกส่วน มีหน้าที่", description: "แผนของคุณ เปลี่ยนได้ตามจังหวะชีวิต" },
  goals: {
    title: "เก็บวันนี้ เพื่อวันของคุณ",
    description: "เป้าหมายเล็กหรือใหญ่ เริ่มจากก้าวต่อไป",
  },
  investments: {
    title: "มองพอร์ต ในภาพเดียว",
    description: "แยกเงินต้น มูลค่า และเงินลงทุนให้ชัดเจน",
  },
  import: { title: "นำเข้าข้อมูล", description: "เริ่มจากไฟล์ แล้วตรวจทานก่อนบันทึก" },
  settings: {
    title: "จัดพื้นที่ ให้เป็นของคุณ",
    description: "สำรองข้อมูลและปรับการใช้งานได้ที่นี่",
  },
};

/** Compose feature modules; presentation state stays separate from finance records. */
export function FinanceApp() {
  const { state, ready, update, storageError } = useFinance();
  const [section, setSection] = useState<Section>("overview"),
    [theme, setTheme] = useState<Theme>("light"),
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
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* No financial data is affected by theme storage failure. */
    }
  }, [theme]);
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
  function commit(next: FinanceState, message = "บันทึกข้อมูลแล้ว"): boolean {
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
        "แก้ไขรายการและอัปเดตยอดรวมแล้ว",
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
        `นำเข้า ${items.length} รายการแล้ว`,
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
    if (commit(next, "บันทึกแผนแบ่งเงินเดือนแล้ว")) setBudgetOpen(false);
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
    if (commit(next, `นำเข้า SCB ${statements.length} ไฟล์ ${items.length} รายการแล้ว`)) {
      setPeriod({ mode: "all", month: combined.at(-1)!.periodEnd.slice(0, 7) });
      navigate("overview");
    }
  }

  const title = SECTION_TITLES[section];
  const showPeriod = ["overview", "transactions", "analytics", "budget"].includes(section);
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        ข้ามไปเนื้อหา
      </a>
      <aside className="sidebar">
        <a
          className="brand"
          href="#overview"
          onClick={() => navigate("overview")}
          aria-label="MONETA ภาพรวม"
        >
          <span className="brand-mark">
            m<span />
          </span>
          <span>
            moneta<span className="brand-period">.</span>
          </span>
        </a>
        <div className="workspace-label">พื้นที่การเงินของคุณ</div>
        <nav className="desktop-nav" aria-label="เมนูหลัก">
          {NAVIGATION.map((item) => (
            <button
              className={section === item.id ? "nav-item active" : "nav-item"}
              key={item.id}
              onClick={() => navigate(item.id)}
              aria-current={section === item.id ? "page" : undefined}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.id === "transactions" &&
                state.transactions.some((transaction) => !transaction.reviewed) && (
                  <span className="nav-dot" />
                )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-note">
            <Icon name="shield" size={18} />
            <div>
              <strong>พื้นที่ส่วนตัว</strong>
              <span>ข้อมูลเก็บในเบราว์เซอร์นี้</span>
            </div>
          </div>
          <button
            className={`nav-item ${section === "settings" ? "active" : ""}`}
            onClick={() => navigate("settings")}
          >
            <Icon name="settings" />
            <span>ตั้งค่าและสำรองข้อมูล</span>
          </button>
          <div className="profile">
            <span className="avatar">M</span>
            <div>
              <strong>My personal space</strong>
              <span>
                {state.mode === "demo" ? "กำลังลองข้อมูลตัวอย่าง" : "พื้นที่ข้อมูลของฉัน"}
              </span>
            </div>
            <Icon name="down" size={15} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <span>พื้นที่ส่วนตัว</span>
            <Icon name="right" size={14} />
            <strong>{NAVIGATION.find((item) => item.id === section)?.label ?? "ตั้งค่า"}</strong>
          </div>
          <a className="mobile-brand" href="#overview" onClick={() => navigate("overview")}>
            moneta.
          </a>
          <div className="header-actions">
            <span className={`data-badge ${state.mode === "personal" ? "personal" : ""}`}>
              <span />
              {state.mode === "demo"
                ? state.investmentLedger?.entries.length
                  ? "พอร์ตจริง · เงินสดตัวอย่าง"
                  : "ข้อมูลตัวอย่าง"
                : "ข้อมูลของฉัน"}
            </span>
            <span className="header-divider" />
            <button
              className="icon-button privacy-toggle"
              aria-label={hidden ? "แสดงจำนวนเงิน" : "ซ่อนจำนวนเงิน"}
              aria-pressed={hidden}
              onClick={() => setHidden(!hidden)}
            >
              <Icon name={hidden ? "eye-off" : "eye"} size={19} />
            </button>
            <button
              className="icon-button"
              aria-label={theme === "light" ? "เปลี่ยนเป็นโหมดดำ" : "เปลี่ยนเป็นโหมดขาว"}
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              <Icon name={theme === "light" ? "moon" : "sun"} size={19} />
            </button>
            <span className="avatar small-avatar">M</span>
          </div>
        </header>
        <main id="main-content" className="main-content">
          <div className="page-heading">
            <div>
              <div className="date-eyebrow">
                {showPeriod
                  ? period.mode === "all"
                    ? "ข้อมูลทั้งหมดที่มี"
                    : period.mode === "year"
                      ? `ปี ${Number(period.month.slice(0, 4)) + 543}`
                      : monthLabel(period.month)
                  : "พื้นที่ของคุณ"}
              </div>
              <h1>{title.title}</h1>
              <p>{title.description}</p>
            </div>
            {section !== "investments" && (
              <button
                className="button primary import-action"
                aria-label="นำเข้า Statement"
                onClick={() => navigate("import")}
              >
                <Icon name="upload" size={17} />
                <span>นำเข้า Statement</span>
              </button>
            )}
          </div>
          {showPeriod && (
            <div className="period-toolbar">
              <div className="segmented" aria-label="ช่วงเวลาวิเคราะห์">
                {(
                  [
                    ["month", "เดือน"],
                    ["year", "ปี"],
                    ["all", "ทั้งหมด"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    className={period.mode === mode ? "active" : ""}
                    aria-pressed={period.mode === mode}
                    onClick={() => setPeriod({ ...period, mode })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="month-picker">
                <Icon name="file" size={16} />
                <span>{monthLabel(period.month)}</span>
                <input
                  type="month"
                  aria-label="เลือกเดือน"
                  min={state.statements?.[0]?.periodStart.slice(0, 7) ?? "2000-01"}
                  max={state.statements?.at(-1)?.periodEnd.slice(0, 7) ?? "2100-12"}
                  value={period.month}
                  onChange={(event) => {
                    if (/^\d{4}-\d{2}$/.test(event.target.value))
                      setPeriod({ ...period, month: event.target.value });
                  }}
                />
                <Icon name="down" size={14} />
              </label>
              <span className="period-scope">{transactions.length} รายการในช่วงที่เลือก</span>
            </div>
          )}
          {storageError && (
            <div className="error-message" role="alert">
              {storageError}
            </div>
          )}
          {!ready ? (
            <div className="loading-state" role="status">
              กำลังเปิดพื้นที่การเงินของคุณ…
            </div>
          ) : (
            <>
              {section === "overview" && (
                <>
                  <div className="metrics">
                    <Metric
                      label={state.statements?.length ? "เงินเข้าตามบัญชี" : "เงินเข้า"}
                      value={state.statements?.length ? summary.bankIn : summary.income}
                      hidden={hidden}
                      icon="incoming"
                      note={
                        state.statements?.length
                          ? "รวมเงินโอนเข้า ไม่ใช่รายได้ทั้งหมด"
                          : "รายได้ในช่วงที่เลือก"
                      }
                      positive
                    />
                    <Metric
                      label={state.statements?.length ? "เงินออกตามบัญชี" : "ใช้จ่ายในชีวิต"}
                      value={state.statements?.length ? summary.bankOut : summary.expenses}
                      hidden={hidden}
                      icon="outgoing"
                      note={
                        state.statements?.length
                          ? "รวมโอนและ Wallet ต้องแยกวัตถุประสงค์"
                          : "ไม่รวมลงทุนและโอนภายใน"
                      }
                    />
                    <Metric
                      label={state.statements?.length ? "ยอดเงินสดท้ายช่วง" : "จัดสรรลงทุนจริง"}
                      value={
                        state.statements?.length
                          ? (chart.at(-1)?.balance ?? state.openingBalance)
                          : summary.investment
                      }
                      hidden={hidden}
                      icon="trending"
                      note={
                        state.statements?.length
                          ? "ตรวจเทียบยอดคงเหลือกับธนาคารแล้ว"
                          : "เงินที่เคลื่อนจากเงินสดไปลงทุน"
                      }
                    />
                    <Metric
                      label="เงินเหลือในช่วงนี้"
                      value={summary.netCashflow}
                      hidden={hidden}
                      icon="wallet"
                      note={
                        state.statements?.length
                          ? "เงินเข้าบัญชี − เงินออกบัญชี"
                          : "เงินเข้า − ใช้จ่าย − ลงทุน"
                      }
                    />
                  </div>
                  {!!state.statements?.length && (
                    <div className="info-note">
                      <Icon name="help" />
                      <p>
                        หมวดทั้งหมดเป็นข้อเสนอเบื้องต้น · เงินเข้าที่ยังไม่ทราบวัตถุประสงค์{" "}
                        {money(summary.unclassifiedIn, hidden, true)} ·
                        เงินออกที่ยังไม่ทราบวัตถุประสงค์{" "}
                        {money(summary.unclassifiedOut, hidden, true)} · ข้อมูลถึง{" "}
                        {state.statements.at(-1)?.periodEnd}
                      </p>
                    </div>
                  )}
                  <div className="overview-grid">
                    <section className="panel cashflow-panel">
                      <div className="panel-heading">
                        <div>
                          <h2>
                            เส้นทางเงินสดของคุณ <span className="live-dot" />
                          </h2>
                          <p>ยอดตั้งต้น + รายการสุทธิสะสม · ไม่ใช่มูลค่าพอร์ต</p>
                        </div>
                        <span className="chart-period-label">
                          {period.mode === "month" ? monthLabel(period.month) : "ตามช่วงที่เลือก"}
                        </span>
                      </div>
                      <div className="chart-total">
                        <strong>
                          {money(chart.at(-1)?.balance ?? state.openingBalance, hidden, true)}
                        </strong>
                        <span>ยอดเงินสดท้ายช่วงตามข้อมูลที่มี</span>
                      </div>
                      <CashflowChart data={chart} hidden={hidden} />
                      <div className="chart-caption">
                        <span>
                          <i className="gradient-dot" />
                          ยอดเงินสดสะสม
                        </span>
                        <span>รวมยอดจากช่วงก่อนหน้า</span>
                      </div>
                    </section>
                    <AllocationPanel
                      state={state}
                      transactions={monthlyTransactions}
                      hidden={hidden}
                      onEdit={() => setBudgetOpen(true)}
                    />
                  </div>
                  {summary.pending > 0 && (
                    <button className="review-callout" onClick={() => navigate("transactions")}>
                      <span className="review-icon">
                        <Icon name="sparkles" size={17} />
                      </span>
                      <span>
                        <strong>อีก {summary.pending} รายการ รอคุณช่วยดู</strong>
                        <small>ตรวจหมวดให้ถูก แล้วภาพรวมจะแม่นยำขึ้น</small>
                      </span>
                      <span className="review-link">
                        ตรวจรายการ <Icon name="right" size={16} />
                      </span>
                    </button>
                  )}
                  <TransactionList
                    transactions={transactions}
                    hidden={hidden}
                    onEdit={setEditing}
                    compact
                    onViewAll={() => navigate("transactions")}
                  />
                  {!!state.statements?.length && (
                    <StatementReport
                      statements={state.statements}
                      transactions={state.transactions}
                      hidden={hidden}
                      onSelect={(month) => {
                        setPeriod({ mode: "month", month });
                        navigate("transactions");
                      }}
                    />
                  )}
                  <GoalsWorkspace
                    goals={state.goals}
                    hidden={hidden}
                    compact
                    onSave={(goals) => commit({ ...state, goals })}
                  />
                </>
              )}
              {section === "accounts" && (
                <AccountsWorkspace
                  state={state}
                  hidden={hidden}
                  onSave={(accounts) => commit({ ...state, accounts }, "บันทึกข้อมูลบัญชีแล้ว")}
                  onNavigate={navigate}
                />
              )}
              {section === "transactions" && (
                <>
                  <div className="section-actions">
                    <p className="muted">เลือกดินสอเพื่อแก้รายการและเพิ่มโน้ต</p>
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
                      เพิ่มรายการ
                    </button>
                  </div>
                  <TransactionList
                    transactions={transactions}
                    hidden={hidden}
                    onEdit={setEditing}
                  />
                </>
              )}
              {section === "analytics" && (
                <AnalyticsWorkspace
                  transactions={transactions}
                  allTransactions={state.transactions}
                  month={period.month}
                  hidden={hidden}
                />
              )}
              {section === "budget" && (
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
                          <h2>ภาระที่ควรเตรียมไว้</h2>
                          <p>รายการหมวดที่อยู่อาศัย บิล และสุขภาพ · {monthLabel(period.month)}</p>
                        </div>
                        <Icon name="receipt" />
                      </div>
                      <div className="fixed-costs">
                        {monthlyTransactions
                          .filter(
                            (item) =>
                              item.kind === "expense" &&
                              ["housing", "bills", "health"].includes(item.categoryId),
                          )
                          .map((item) => (
                            <button key={item.id} onClick={() => setEditing(item)}>
                              <span>{item.description}</span>
                              <strong>{money(item.amount, hidden)}</strong>
                              <Icon name="edit" size={15} />
                            </button>
                          ))}
                      </div>
                      <p className="source-note">
                        แผนนี้เป็นเป้าหมายการจัดสรร การกันเงินในแผนไม่ได้หมายความว่ามีการโอนเงินจริง
                      </p>
                    </section>
                  </div>
                </>
              )}
              {section === "goals" && (
                <GoalsWorkspace
                  goals={state.goals}
                  hidden={hidden}
                  onSave={(goals) => commit({ ...state, goals }, "บันทึกเป้าหมายแล้ว")}
                />
              )}
              {section === "investments" && (
                <InvestmentWorkspace
                  ledger={state.investmentLedger}
                  holdings={state.holdings}
                  hidden={hidden}
                  onSave={(investmentLedger) =>
                    commit({ ...state, investmentLedger }, "บันทึกพอร์ตลงทุนแล้ว")
                  }
                  onSaveHoldings={(holdings) =>
                    commit({ ...state, holdings }, "บันทึกสินทรัพย์แล้ว")
                  }
                />
              )}
              {section === "import" && (
                <ImportWorkspace
                  state={state}
                  onImport={importTransactions}
                  onScbImport={importStatements}
                />
              )}
              {section === "settings" && <SettingsWorkspace state={state} onReplace={commit} />}
            </>
          )}
          <footer className="page-footer">
            <span>
              <Icon name="shield" size={14} />
              {state.mode === "demo"
                ? state.investmentLedger?.entries.length
                  ? "กระแสเงินสดตัวอย่าง · พอร์ตลงทุนบันทึกในเบราว์เซอร์นี้"
                  : "ชุดข้อมูลตัวอย่าง · ไม่เชื่อมบัญชีธนาคาร"
                : "ข้อมูลในเบราว์เซอร์นี้ · ไม่ซิงก์ข้ามอุปกรณ์"}
            </span>
            <span>
              {latest ? `ข้อมูลล่าสุด ${latest}` : "ยังไม่มีรายการ"}
              <span className="footer-separator">|</span>moneta.
            </span>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="เมนูมือถือ">
        {(
          [
            ["overview", "home", "ภาพรวม"],
            ["accounts", "card", "บัญชี"],
            ["transactions", "list", "รายการ"],
            ["budget", "layers", "แผน"],
          ] as const
        ).map(([id, icon, label]) => (
          <button
            key={id}
            className={section === id ? "active" : ""}
            aria-current={section === id ? "page" : undefined}
            onClick={() => navigate(id)}
          >
            <Icon name={icon} size={21} />
            <span>{label}</span>
          </button>
        ))}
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
          <span>เพิ่มเติม</span>
        </button>
      </nav>
      {moreOpen && (
        <div className="mobile-more">
          <div className="mobile-more-heading">
            <strong>พื้นที่การเงินของคุณ</strong>
            <button
              className="icon-button"
              aria-label="ปิดเมนูเพิ่มเติม"
              onClick={() => setMoreOpen(false)}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
          {[
            ...NAVIGATION.filter(
              (item) => !["overview", "accounts", "transactions", "budget"].includes(item.id),
            ),
            { id: "settings" as const, label: "ตั้งค่าและสำรองข้อมูล", icon: "settings" },
          ].map((item) => (
            <button key={item.id} onClick={() => navigate(item.id)}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
              <Icon name="right" size={16} />
            </button>
          ))}
        </div>
      )}
      {editing && (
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
              if (commit(base, "เพิ่มรายการแล้ว")) setEditing(null);
            }
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {budgetOpen && (
        <BudgetEditor state={state} onSave={saveBudget} onClose={() => setBudgetOpen(false)} />
      )}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" size={17} />
          {toast}
        </div>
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
}: {
  label: string;
  value: number;
  hidden: boolean;
  icon: string;
  note: string;
  positive?: boolean;
}) {
  return (
    <div className="metric">
      <span>
        {label}
        <Icon name={icon} size={16} />
      </span>
      <strong className={value < 0 ? "negative" : ""}>{money(value, hidden, true)}</strong>
      <small>
        <i className={positive ? "metric-dot positive-dot" : "metric-dot"} />
        {note}
      </small>
    </div>
  );
}

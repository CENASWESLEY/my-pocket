# Changelog

## Unreleased

- Show monthly inflow/outflow line totals in annual/all-history Overview views while retaining daily lines for a selected month and continuous cumulative lines. Add Game top-ups and Family support categories to transaction editing, filtering, CSV imports and bulk categorization; partition family receipts separately in Analytics.

- Use full ISO dates/months as chart lookup keys and format visible ticks separately, fixing tooltips that jumped to an earlier year with the same day/month label. Preserve cumulative amounts across month/year boundaries, show full tooltip dates, distinguish cumulative flow labels, and reset hover state when changing chart views.

- Add recoverable deletion for saved personal transaction notes and non-bank CSV entries, with immediate undo and a persistent transaction trash included in JSON backups. Recalculate active totals and restore exact original entries without touching bank statements or investment trades.

- Add bulk categorization in Analytics with per-entry, per-group and displayed-period selection. Commit one validated update, preserve original cash movements and source evidence, and refresh category totals immediately.

- Use a shared Calendar/row statement layout grouped by month and full calendar date across Dime Save, broker transfers, stock cash movements, manual account entries and stock trading history. Hide the PDF evidence column without discarding source records, and use one divider between investment calculation settings and supplemental THB display.

- Separate Accounts into SCB, Dime Save, Dime USD cash and Dime asset value, preserving legacy combined Dime snapshots without counting them again. Support dated THB estimates and manual entries independently of native USD trade accounting.
- Read encrypted KKP Dime Save THB PDFs locally, verify every debit/credit against running and printed closing balances, retain source pages, and deduplicate repeated or overlapping imports. Match SCB internal transfers only with beneficiary suffix and unique opposite amount/date evidence.
- Replace the duplicated bank transaction list on Accounts with the Dime Save statement and account-specific detail views. Remove Dime cash movements from Investments, expose calculation settings directly, and label per-stock trading statements.

- Remove native button frames and hover fills from clickable overview metrics in standard and glass modes. Give page sections, notices, toolbars and import panels a consistent spacing flow while preserving metric drilldown navigation.

- Make overview totals open their contributing transaction lists with validated month/year/all-history and metric payloads in the URL. Preserve scope on reload and browser history, reset unrelated list filters, and explain opening carry for closing balances.

- Explain cumulative sale turnover separately from net contributed capital and profit. Add a filter-aware provenance table and CSV export of actual Sell executions; preserve the existing cost matching and realized profit.
- Show approximate THB below USD by default, with persisted visibility and automatic daily ECB reference or a dated manual rate. Keep both cached sources separate and leave USD accounting unchanged.

- Rebuild the investment summary around native USD: portfolio value, realized trading profit plus net income, unrealized profit and total profit, with retained gains after closing positions. Chart values stay USD; dated THB reference conversion is optional display only.
- Default new CSV imports and journal entries to USD. Safely correct the original untagged all-THB CSV import with an on-device pre-migration backup, preserving executions, IDs, notes, review flags and reimport identity. Mixed currencies and bank/FX cash require explicit review.
- Add a separately stored USD platform checkpoint with calculated-versus-observed differences. Reference figures never post trades, fees or balancing cash; missing market prices and unresolved quantities remain visibly provisional.

- Make cumulative realized profit the leading investment metric. Fully sold stocks now display retained realized profit rather than a zero remaining market value. Add an expandable sale-by-sale proceeds, disposed-cost and profit breakdown with full USD precision and direct entry editing, using the same FIFO/average ledger engine without posting duplicate income.

- Offer dated ECB reference rates via Frankfurter for optional THB secondary amounts. Keep the original USD execution amounts and a guarded correction for mistaken import labels.
- Add FIFO alongside legacy weighted-average accounting, explicit last-execution valuation estimates, and cash/cost/profit reconciliation diagnostics.
- Track confirmed SCB–Dime owned-account transfers separately from spending. Link existing broker funding without posting duplicate deposits and show the native broker cash statement in Accounts.
- Add an optional reviewed cash/FX CSV interchange template with exact duplicate exclusion and possible-duplicate warnings. Dime PDF parsing awaits a verified sample; transaction confirmations from email are not required for this scope.
- Preserve local records, source evidence, IDs, notes, currency separation, backups and the existing theme branch.

## 1.0.0

- Keep the existing MarkPocket interface on `main`; the new overview design is isolated on `theme/overview-studio`.
- Browse SCB verification cards one year at a time using the year dropdown and previous/next buttons. Cards show the closing balance and original inflow/outflow; source details and individual reconciliation checks expand on demand.
- Show exactly January–December in the analytics bar chart. Changing the chart year updates the period controls; all-history mode keeps its full-history detail scope while paging through one chart year at a time. Clicking a month selects that month throughout the analysis.
- Separate salary from other incoming cash in expandable transaction groups, without double counting or treating internal transfers as income.
- Preserve Thai/English, light/dark and glass appearances, editable categories, local data, statement provenance and backup compatibility.

Validation: TypeScript, static production export, financial regression tests and responsive browser checks.

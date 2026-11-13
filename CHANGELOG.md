# Changelog

## Unreleased

- Make cumulative realized profit the leading investment metric. Fully sold stocks now display retained realized profit rather than a zero remaining market value. Add an expandable sale-by-sale proceeds, disposed-cost and profit breakdown with full USD precision and direct entry editing, using the same FIFO/average ledger engine without posting duplicate income.

- Show THB as the main investment amount with USD alongside, using dated ECB reference rates via Frankfurter. Keep the original execution currency and provide a guarded correction for mistaken import labels.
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

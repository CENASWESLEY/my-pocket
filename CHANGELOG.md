# Changelog

## 1.0.0

- Keep the existing MarkPocket interface on `main`; the new overview design is isolated on `theme/overview-studio`.
- Browse SCB verification cards one year at a time using the year dropdown and previous/next buttons. Cards show the closing balance and original inflow/outflow; source details and individual reconciliation checks expand on demand.
- Show exactly January–December in the analytics bar chart. Changing the chart year updates the period controls; all-history mode keeps its full-history detail scope while paging through one chart year at a time. Clicking a month selects that month throughout the analysis.
- Separate salary from other incoming cash in expandable transaction groups, without double counting or treating internal transfers as income.
- Preserve Thai/English, light/dark and glass appearances, editable categories, local data, statement provenance and backup compatibility.

Validation: TypeScript, static production export, financial regression tests and responsive browser checks.

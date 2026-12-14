# v0.2 independent acceptance testing

Preview: https://giswindsor.github.io/Personal-Finance/preview/branches/feature--application-foundation/

Use a separate synthetic database only. Do not modify the owner's working database, production, repository or Google permissions. If authorization requires owner interaction, stop and report the blocker. Never include tokens or private financial records in reports.

## Test matrix
- Connection: connect, discover available databases, reopen remembered database after reload, switch explicitly, disconnect. Confirm active database indicator and local feedback.
- Settings: collapsed sections, fresh verification, export backup and restore to a separate database; confirm source unchanged.
- Budget: create expense category, save planned/actual, reload, month switching and unsaved warning, recurring defaults, archive, minimum budget, monthly visibility.
- Income: create monthly and biweekly schedules, check projected dates, record actual income and verify budget/dashboard totals.
- Annual summary and history: year selection, date filters, missing records, compare totals with monthly records.
- Debt: create $1000 zero APR debt with $100 monthly payment; expect 10 months at $100 budget. Test archive, restore, dated balances, promotions and future borrowing on synthetic records.
- Assets: record $5000 asset and $1000 liability; expect $4000 current net worth. Record earlier balances and check trend. Archive liability and confirm earlier snapshot remains unchanged. Test historical status entry and same-date correction.
- Backup: compare synthetic records before and after restore, including lifecycle events.
- Navigation: verify functioning tabs, errors, responsive behavior; record cosmetic issues separately.

Report each case as PASS, FAIL or BLOCKED, with steps, expected/actual results, severity and screenshots of synthetic data only. Do not claim unexecuted cases passed. Do not change production. Visual polish is deferred.

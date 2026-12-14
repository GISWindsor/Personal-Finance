# Finance Manager changelog

## 0.3.0 — Desktop release
- Added subscription tracking, renewal projections, price and status history, and Budget links.
- Grouped linked expenses, recurring allocations, and projected charges under expandable Budget rows.
- Added AppFolio PDF, CSV, and TSV rental statement imports, manual entries, property management, and reviewed owner transfers to Budget.
- Added a manual transaction register and reconciliation against recorded Budget actuals.
- Desktop QA on candidate 24bee9a passed six release checks. The narrower desktop layout check remains open. See [release notes](RELEASE-NOTES-v0.3.md) and the [acceptance record](TESTING-v0.3.md).

## 0.2.2 — Database management stabilization
- Discover authorized databases by fresh schema checks regardless of filename.
- Timestamp new databases and refresh choices after import or manual opening.
- Batch structural checks with bounded concurrency and separate discovery status.
- Independent regression: 6 passed, 0 failed, 1 blocked; network interruption and C04 remain unverified.


## 0.2.1 — Maintenance release
- Timestamp imported database names using local import time including milliseconds.
- Display hidden expense category counts only when applicable.
- No changes to existing database records or names.


## 0.2.0 — Released
- Independently passed the final data-integrity gate (8/8) on development commit `232cd798591847d8d50f6574653bba4a66e72ad7`.
- Corrected monthly budget persistence: untouched actuals remain missing; planned-only changes, explicit zero, nonzero and clearing a recorded actual retain distinct semantics.
- Updated Dashboard, Income, Budget, Annual Summary and Financial History to distinguish recorded data from missing coverage.
- Added income scheduling, enhanced debt and promotion planning, assets and liabilities history, net-worth trend, budget scenarios and Google database/backup controls.
- See [RELEASE-NOTES-v0.2.md](RELEASE-NOTES-v0.2.md) for coverage, limitations and the owner-approval deployment gate.
- Historical recorded zeros remain unchanged. C04 first-use single-database discovery is deferred for broader distribution.

## 0.1.0 — Public beta
- Private Google Sheets database, budget, income, debt planning, assets and backup/restore.

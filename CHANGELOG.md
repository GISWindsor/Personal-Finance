# Finance Manager changelog

## 0.2.1 — Maintenance release candidate
- Timestamp imported database names using local import time, including milliseconds.
- Show hidden expense category counts in budget totals only when applicable.
- Both changes passed automated build and tests. Existing database records and names are unchanged.
- Production deployment awaits explicit owner approval.


## 0.2.0 — Accepted release candidate; production approval pending
- Independently passed the final data-integrity gate (8/8) on development commit `232cd798591847d8d50f6574653bba4a66e72ad7`.
- Corrected monthly budget persistence: untouched actuals remain missing; planned-only changes, explicit zero, nonzero and clearing a recorded actual retain distinct semantics.
- Updated Dashboard, Income, Budget, Annual Summary and Financial History to distinguish recorded data from missing coverage.
- Added income scheduling, enhanced debt and promotion planning, assets and liabilities history, net-worth trend, budget scenarios and Google database/backup controls.
- See [RELEASE-NOTES-v0.2.md](RELEASE-NOTES-v0.2.md) for coverage, limitations and the owner-approval deployment gate.
- Historical recorded zeros remain unchanged. C04 first-use single-database discovery is deferred for broader distribution.

## 0.1.0 — Public beta
- Private Google Sheets database, budget, income, debt planning, assets and backup/restore.

# Finance Manager roadmap

Development changes stay on feature/application-foundation; production releases require owner approval. Group related code and tests into commits where tooling permits. Verify automated checks and perform a consolidated browser test before release.

## Feedback triage
- Critical: calculation errors, data loss, security — immediate.
- Functional: broken or missing essential controls — current milestone.
- Enhancement: record in backlog, schedule by milestone.
- Cosmetic: batch into visual review.

## v0.2 — Core financial management
- [ ] Verify latest history range, income schedules, asset and liability history changes in browser and CI.
- [ ] Historical account opening/closing dates; preserve archived history without inventing dates.
- [ ] Net worth trend chart with missing-data coverage.
- [ ] Account-specific database discovery and authorization isolation.
- [ ] Improve release infrastructure; prevent unapproved production changes.
- [ ] Consolidated visual consistency review, responsive layouts, regression tests, backup/restore compatibility.
- [ ] Owner approval for production release.

## Later proposed milestones
- v0.3: subscriptions, rental properties, transactions; avoid duplicate budget actuals.
- v0.4: forecasting, retirement, advanced payoff scenarios, goals.
- v0.5: reporting, exports, integrations, tax planning.
- v1.0: security review, performance, accessibility, documentation, end-to-end testing.

## Backlog
- Income schedule gaps/overlap warnings; early deposit offsets and individual payment overrides.
- Shared chart legends and consistent semantic colors across modules.
- Historical chart monthly granularity for short ranges (current grouping is annual).
- Verify missing vs zero historical records and archived account handling.
- Review unsaved edit protection and error recovery.
- Shared GitHub Pages origin remains a security limitation; evaluate isolation before full public release.

## Owner priority clarification
Complete v0.2 functional work and regression checks before a dedicated visual refinement pass across functioning tabs. Defer cosmetic crowding, spacing and minor layout changes to that pass unless they prevent use. Preserve production approval gate.

## Owner acceptance decisions — 2026-12-10
- C05: defer isolated single-database discovery verification to Wick's next QA cycle; never delete or alter owner data to establish the fixture.
- N06: defer phone/tablet acceptance to a future responsive-design milestone; prioritize desktop browser use.
- R01: owner reports direct zero-income saving appears to work after corrective change; independent regression remains optional for next QA cycle.
- Proceed to desktop visual refinement; outstanding coverage is not a test pass. Production release still requires explicit owner approval.

## Independent QA visual review
Every Wick acceptance or regression assignment should also request a desktop visual and usability review of the tested views: spacing, alignment, typography, hierarchy, chart readability, controls, consistency and unnecessary scrolling. Report cosmetic recommendations separately from functional PASS/FAIL/BLOCKED results, with screenshots where possible, priority and suggested improvements. Owner/developer review recommendations before implementation; do not change code or owner data during independent QA. Preserve the deferred phone/tablet scope unless explicitly reopened.

## v0.3 implementation
- Subscription register: separate optional table, active/inactive status, manual renewal dates, monthly/quarterly/annual equivalents.
- Next: legacy source mapping, budget category linkage and explicit reconciliation; no automatic actuals.
- Rental properties and transactions follow subscription acceptance.

## v0.3 — Owner-approved sub-budget architecture (2026-12-10)
- Optional allocations inside existing expense categories, initially one level deep. Parent planned and actual totals remain authoritative; allocations never add to aggregate budget totals.
- Separate expense purpose, payment account, and budget category. Credit card repayment and underlying purchases must not be counted twice.
- Show allocated amount, remaining allocation, and over-allocation warnings; expand/collapse parent details. Preserve existing flat categories and blank versus explicit zero actuals.
- Subscription budget treatment: standalone category association, included in parent allocation, or tracking only. No automatic actuals or silent changes to planned amounts.
- Preserve historical monthly allocations and archived records; optional schema additions must round-trip through backups and older databases must remain readable.
- Sequence: sub-budget foundation, subscription linkage, subscription history/filtering and legacy source review, rental properties, transactions, reconciliation, independent acceptance.
- Test parent totals unchanged, multiple allocations, over-allocation, archived categories, database switching, backup/restore, and no duplicate expense reporting.

## v0.3 shipped for desktop

Production v0.3.0 was deployed after owner approval. See [release notes](RELEASE-NOTES-v0.3.md) and the [final acceptance record](TESTING-v0.3.md).

| Feature | Implementation |
| --- | --- |
| Subscription register, redesign, renewals and numeric entry | Implemented |
| Subscription budget linkage and price/status history | Implemented |
| Monthly and recurring sub-budget management | Implemented |
| Included expense links and parent amount limits | Implemented |
| Legacy subscription review and import | Implemented for recognized source columns and complete rows |
| Subscription sorting, status filtering and search | Implemented |
| Rental property register and monthly cash flow | Implemented |
| Manual transaction register and clearance tracking | Implemented |
| Cross-module reconciliation | Implemented as a comparison of cleared transactions and saved budget actuals |
| Final desktop regression | 6 passed, 0 failed, 1 blocked |
| Narrow desktop layout at approximately 1024 px | Open |

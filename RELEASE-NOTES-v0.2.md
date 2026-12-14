# Personal Finance Manager — v0.2.0 Release Notes

**Release status:** Accepted for existing-user personal use; **production deployment awaiting explicit owner approval**.

**Accepted application candidate:** `232cd798591847d8d50f6574653bba4a66e72ad7` (development branch `feature/application-foundation`).

**Independent acceptance:** Wick's final targeted data-integrity check reported **8 PASS, 0 FAIL, 0 BLOCKED** using an independent test account and synthetic databases. GitHub Actions run [48656467506](https://github.com/GISWindsor/Personal-Finance/actions/runs/48656467506) completed successfully for this candidate.

## What's included

- Revised Dashboard with monthly financial results, progress indicators and clear handling of missing actuals.
- Dedicated Income schedules and recording, including recurring payment dates and observed-holiday/business-day handling.
- Monthly expense budgets with category scheduling, defaults, hiding/archiving, planned amounts and separately recorded actuals.
- Annual Summary and Financial History with range filtering, partial coverage and explicit distinctions between missing values and recorded zeros.
- Budget Scenarios for normal versus minimum spending, including a scrollable category comparison.
- Debt Management with accounts, promotions, payment schedules, payoff strategies, projections and supporting charts.
- Accounts & Assets with valuations, liability balance history, historical lifecycle events, asset allocation and net-worth history.
- Google Sheets database discovery/selection, reconnect controls, verification, and backup/restore tools.
- Automated tests for income schedules, payoff calculations, asset history and missing-versus-zero reporting.

## Data-integrity correction

Saving a budget month now preserves untouched expense actuals as **unrecorded** rather than silently saving $0.00. Planned-only edits do not create actual expense records. An explicitly entered $0.00 remains a recorded value. Clearing an actual restores its missing state.

The change was independently checked for persistence, Annual Summary coverage, Financial History coverage, cross-view agreement and backup/restore. A synthetic backup restored into a separate database preserved all four states—blank, explicit zero, nonzero and planned-only—with 13 exported tables matching.

**Existing historic zeros have not been rewritten or inferred.** There is no automatic retrospective cleanup of records created before this fix.

## Scope and known limitations

- This is an **existing-user personal-use release**, not a claim of broad public onboarding readiness.
- **C04:** Automatic discovery on the very first connection when exactly one database is authorized and no selection is remembered was not independently tested. The multiple-file chooser and remembered reopening were previously checked. New users may need to select or open a database manually. Verify C04 before broader distribution.
- Phone/tablet layouts, other browsers, first-time production Google OAuth consent, full accessibility/security/performance testing and high-volume fault injection were outside the independent acceptance scope.
- GitHub Pages production and development are assembled into a single deployment artifact from **separate Git branches**. Successful preview CI is **not** proof that the accepted application is live at the public production URL.
- Historical financial data predating account lifecycle snapshots may lack reliable opening dates. Do not infer missing historical valuations or liability balances.
- The shared `giswindsor.github.io` origin requires additional isolation/security review before offering the app broadly.

## Release procedure — approval gated

1. Obtain the owner's **explicit approval to deploy v0.2 to production**. Merely accepting test results or these notes does not authorize the production branch update.
2. Before changing production, confirm the accepted candidate is still `232cd798591847d8d50f6574653bba4a66e72ad7` and inspect the current `release/public-v1` head. Review the branch divergence; **do not force-reset or overwrite release-only commits without reconciling them**.
3. Prepare the release with production-appropriate version/channel identifiers and deploy from `release/public-v1` using the configured GitHub Pages workflow. Preserve the development preview and production OAuth configuration.
4. Confirm the triggered workflow completes successfully. Independently inspect the public site at https://giswindsor.github.io/Personal-Finance/ for the served application version/revision; a green workflow alone does not establish what the public site serves.
5. Verify normal database connection and read-only navigation without altering the owner's historical data. Report the actual public revision, URL and outcome. Record any rollback action if checks fail.

**No production release is represented as completed by this document.**

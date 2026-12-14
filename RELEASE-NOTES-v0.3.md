# Personal Finance Manager v0.3.0 release notes

**Status** Released to production for desktop use with owner approval.  
**App** [Production](https://giswindsor.github.io/Personal-Finance/)  
**Accepted candidate** [24bee9a](https://github.com/GISWindsor/Personal-Finance/commit/24bee9a169b9f38ba5cb2fd83bbcb9c060495121)  
**Initial production release** [7eba013](https://github.com/GISWindsor/Personal-Finance/commit/7eba013741631ac4a5f799ee63e23f99276afa3b) · [Deployment run](https://github.com/GISWindsor/Personal-Finance/actions/runs/49389779516) · [Live revision](https://giswindsor.github.io/Personal-Finance/revision.json)

## What shipped

- Subscriptions with renewal projections, price and status history, search, filters, sorting, legacy import review, and inline Budget links.
- Expandable monthly Budget groups for linked expenses, recurring allocations, and expected subscription charges. Parent amounts drive the totals, and linked entries have planned and actual limits.
- Rental statement review and import for AppFolio PDF, CSV, and TSV. The same register supports manual entries, property archiving and restoration, and deletion after confirmation.
- Saved Budget destinations for rental disbursements and contributions. Applying a reviewed transfer sets the selected category’s full monthly actual. Existing actuals require confirmation. For a mixed category such as Misc Expense, enter the combined actual in Budget.
- Optional manual Transactions register with clearance tracking and a comparison against saved Budget actuals.

## Verification and scope

The production build, all 33 automated tests, and the Pages deployment passed. The public revision and application bundle were verified after deployment. Wick reported six passes, zero failures, and one blocked check using a dedicated QA account and synthetic databases. See [v0.3 acceptance record](TESTING-v0.3.md).

Desktop controls were checked at 1363 × 936 CSS pixels. The ~1024 px check remains open. Signed-in production behavior remains unverified. The release retained the production Google OAuth configuration and legal pages.

# Financial database design (proposed v1)

Synthetic development only. Do not import real records yet.

Each table has a header row, stable record IDs and explicit types. Monetary amounts use integer cents; dates use ISO calendar dates; missing values remain null, not zero. Monthly periods use YYYY-MM. No credentials or account numbers.

| Sheet | Columns |
| --- | --- |
| Metadata | key, value |
| Categories | id, name, kind, active |
| MonthlyBudget | id, period, category_id, planned_cents, actual_cents, updated_at |
| Accounts | id, name, kind, active |
| BalanceHistory | id, account_id, date, balance_cents |
| Debts | id, account_id, apr_basis_points, minimum_cents |
| Promotions | id, debt_id, end_date, remaining_cents, kind |
| Transactions | id, account_id, date, category_id, amount_cents, description |
| Subscriptions | id, name, amount_cents, cadence, next_date |
| Forecasts | id, name, period, category_id, amount_cents |
| Retirement | id, scenario, age, monthly_income_cents |
| Rental | id, date, category_id, amount_cents, description |

First implementation target: Metadata, Categories and MonthlyBudget. Preserve DemoBudget unchanged. Validate schema before writes; reject unsupported versions. Do not silently overwrite existing tables. Later tables are proposals pending workbook mapping. Audit and backup design must precede production use. Shared GitHub Pages origin is not approved for real records.

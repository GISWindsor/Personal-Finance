# Security requirements

- Never commit actual financial records, credentials, tokens or exports.
- Use fictional data on all GitHub Pages previews.
- Use a dedicated production origin before enabling Google OAuth for real records.
- Use Google drive.file authorization and restricted spreadsheets; authorize existing files via Picker or create them through the app.
- Keep access tokens in memory; clear on logout and expiry. No tokens or financial data in persistent browser storage.
- Validate unauthorized access and financial calculations before migration.
- This prototype has no authentication or database connection and is not approved for real data.

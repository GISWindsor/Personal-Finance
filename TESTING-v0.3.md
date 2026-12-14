# v0.3 final desktop acceptance record

**Tester** Wick, using a dedicated QA account and synthetic Google spreadsheets on the live development preview.  
**Candidate** [24bee9a](https://github.com/GISWindsor/Personal-Finance/commit/24bee9a169b9f38ba5cb2fd83bbcb9c060495121) · [Candidate build](https://github.com/GISWindsor/Personal-Finance/actions/runs/49386217599)  
**Result** 6 PASS · 0 FAIL · 1 BLOCKED. Approved for desktop production use. No data-integrity defects were reported.

| ID | Result | Observed evidence |
| --- | --- | --- |
| R01 Rental imports | PASS | Five PDF rows imported with correct signs and amounts. A description continued across the page boundary. Reimport after reload recognized all five rows. CSV and TSV previewed correctly. Cancelling TSV added nothing. |
| R02 Property management | PASS | Source labels distinguished manual and imported rows. Archive and restore preserved history. Legacy-only deletion preserved all five same-name imports and the new manual entry after reload. Full deletion affected only the disposable property. |
| R03 Budget mappings | PASS | Rental settings started collapsed. Destinations persisted through reload and month switching. Changing the mapping preserved the saved actual. |
| R04 Owner transfers | PASS | Replacement warning was visible. Cancelling kept the existing $44.25. Applying posted $1,964.31 to Misc Expense and $371.49 to income. Reapplying did not double either amount. Budget, Income, and Annual Summary agreed after reload. Manager receipts and expenses stayed in rental history. |
| R05 Grouped Budget and F07 | PASS | Linked bills, a $51 recurring allocation, and a $55 projected charge appeared beneath the correct parent without double-counting. The inline subscription link persisted. An over-limit save named the parent, kept the draft editable, and accepted the corrected amount. |
| R06 Upgrade and backup | PASS | A v0.2.2-format fixture loaded before new features were used. All 11 exported tables matched after restoration, including archive status, mappings, links, blanks, and explicit zeros. The original export was unchanged. |
| R07 Narrow desktop | BLOCKED | Controls were reachable at 1363 × 936 CSS pixels. The browser could not be set to the target width of approximately 1024 px. |

Wick’s earlier acceptance round cleared all 11 functional checks after the F07 fix. No owner data, production records, or repository code were changed during QA. Post-deployment verification covered the public bundle and served revision. Signed-in production checks were outside that verification.

# Workbook mapping report

Source inspected: `C:\Users\ADMIN\Downloads\Ranking Updates.xlsx` (265,488 bytes; last modified 2026-12-04 09:55 local time). Inspection was read-only. Subsequently, on user request, assignable records were imported while the 19 listed unassignable cells were excluded.

| Sheet | Platform | Keyword column | Date headers | Keyword rows | Date range | Duplicate normalized keywords | Duplicate dates |
| --- | --- | --- | ---: | ---: | --- | ---: | ---: |
| IND- GOOGLE | google_india | A | 23 | 30 | 2026-10-29–2026-12-01 | 0 | 0 |
| IND- YT | youtube_india | A | 23 | 30 | 2026-10-29–2026-12-01 | 0 | 0 |
| USA- GOOGLE | google_usa | A | 22 | 30 | 2026-10-29–2026-12-01 | 0 | 0 |
| USA- YT | youtube_usa | A | 22 | 30 | 2026-10-29–2026-12-01 | 0 | 0 |

Header row is row 1, with `Keywords` in A1 and Excel date serials in the date headers. Row 2 is blank. Rank cells contain positive integers, N/A, and blanks. The user confirmed that Google values are exact website positions and YouTube values are first matching video positions from the relevant channel or channels.

Issues requiring review before import:

- IND- YT has five populated cells in column Z without a date header; Z21 contains `v` (Buy Telegram Members). These cells cannot be assigned a date safely.
- USA- GOOGLE has a populated cell in column Z without a date header.
- USA- GOOGLE E17 contains `-` (Best SMM Panel for Instagram), whose meaning is not established.

N/A is ambiguous and must be stored as unknown if imported; blanks are skipped. The user authorized proceeding with available records; the undated, unassigned, and invalid cells were excluded without inventing values. Totals above count rows and date headers, not imported records. Report generated before any import.

Detailed ExcelJS inspection also found 12 populated cells on row 1000 without keywords: 2 in IND- GOOGLE, 4 in IND- YT, 4 in USA- GOOGLE, and 2 in USA- YT. The parser flags them rather than assuming their purpose. The dated keyword cells contain 982 numeric positions, 1,657 N/A values, 60 blanks, and one invalid `-`; six further values are in undated column Z. These cells were excluded because they have no keyword.

## Completed import

On 2026-12-04, the user authorized importing the available records. Imported 30 keywords and 2,639 records (982 numeric and 1,657 unknown), skipped 60 blank cells, and excluded 19 unassignable cells. The import run records the exclusions individually. Database checks found zero duplicate groups and verified four sampled records. See `last-import-summary.json` for the run details.
## Final verification

On 2026-12-04, all 2,639 assignable workbook records were independently reconciled against MongoDB: zero missing records and zero mismatched positions or statuses across 30 keywords. The 19 user-approved exclusions remain listed above and in the saved import summary. The import preview, validation and confirmation gate, saved history, and mobile navigation were exercised at desktop (1440px), tablet (768px), and mobile (390px) widths; no browser page errors were observed.

## Reconciliation on 2026-12-07

The original workbook SHA-256 remains `62035aa8d5aa2019a80f2c94dd52bef3fcd155c2f571935208effadbfabb5214`. A fresh, read-only reconciliation compared every assignable workbook value and status with the imported records: 2,639 matched, none were missing or mismatched, and there were no duplicate imported-record groups. The workbook and database were not modified.

The 19 excluded cells were inspected again. Twelve are on row 1000 without a keyword (ten `N/A` and two `v` values); six are in column Z without a date (five `N/A` and one `v`); and USA- GOOGLE E17 contains an unexplained `-`. Neither a missing keyword or date nor the meaning of `v` or `-` can be established from the workbook. They remain excluded rather than being assigned a fabricated value or date.

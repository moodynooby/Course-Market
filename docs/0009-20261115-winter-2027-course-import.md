# Winter 2027 Course Directory Import

- Status: complete
- Owners: Persistence, Course Catalog
- Last Updated: 2026-12-15
- Related Files: `scripts/csv_to_semester_json.py`, `db/seed.ts`, `db/schema.ts`, `Course_Directory_Winter_2027.xlsx`

## Context & Motivation

The Winter 2027 directory arrives in a new `Schedule` format:

```text
Section 1 | 08:00-09:30 (Wed) (04-01-2027 to 18-04-2027)
```

The previous importer only understood the legacy `Mon [08:00 to 09:30] [04-01-2027 to 18-04-2027]` shape, so it produced zero time slots for every Winter 2027 course. It also only read `.csv`, ignored the course description column, and omitted the `semesters` row that courses and sections reference — making a fresh database seed fail on the foreign key.

## Import Contract

- **Input:** one `.xlsx` workbook (first worksheet) or one `.csv` export of the same sheet. XLSX parsing uses the Python standard library only: shared strings, inline strings, and cached cell values.
- **Default discovery:** a single root-level `Course_Directory_*.xlsx` or `.csv` is detected automatically. If same-basename `.xlsx` and `.csv` files both exist, the workbook is selected. Multiple distinct sources require `--input`.
- **Output:** `.import/semesters/{semesterId}.json` (gitignored scratch file) with `semesterId`, `semesterName`, and a flat `sections` array. The application never reads this file; courses are served from Postgres.
- **Section id:** `{courseCode}-{sectionNumber}-{semesterId}` lowercased and stripped, for example `COM101-001-winter2027`. Including the semester avoids collisions when the same course is offered in a later year.
- **Section numbers** are zero-padded to three digits. Rows without a section header, and `TBA` schedules, produce a single section with no time slots.
- **Duplicates:** identical meetings repeated in one schedule cell are deduplicated; two sections sharing an id fail the import.
- **Fields:** course code, name, subject (leading letters), credits, instructor (placeholder names removed), description, raw prerequisite and antirequisite text, GER categories, and time slots with ISO start/end dates. Prerequisite and antirequisite text is informational only and does not affect schedule generation. A cell containing `None` is normalized to an absent value.
- **Validation:** the converter aborts on empty output, duplicate sections, unknown weekdays, or meetings that end before they start.

## Seed Contract

`pnpm run db:seed [file…]` defaults to every `.import/semesters/*.json` when no file is passed. Per file it:

1. Upserts the `semesters` row (preserving an existing `isActive` value).
2. Deletes sections for that semester that are absent from the file.
3. Upserts courses, then sections, in batches of 500 rows.
4. Deletes courses for that semester that are absent from the file.
5. Compares database row counts with the file and exits non-zero on mismatch.
6. Deletes the seeded file (and the now-empty `.import/` tree) so the JSON cannot drift into a second source of truth.

The refresh semantics mean a corrected directory replaces stale data instead of accumulating it. User profile selections are stored as JSON, so a removed section simply becomes unresolvable rather than blocking the delete.

Apply database schema changes to the target database with `pnpm run db:push` before deploying code that selects the new metadata columns.
The new columns are nullable, so existing course rows remain valid after the schema update; absent metadata is omitted when displaying those courses.

## Verification

- The refreshed Winter 2027 workbook contains 220 courses and 365 sections, of which 9 have no scheduled time.
- Dry-run audit of the refreshed workbook: all 220 course rows have codes and names; all 1,077 non-empty schedule lines are either valid meetings or `TBA`; no schedule lines were unparsed, and semester validation reports no errors.
- The directory provides prerequisite and antirequisite source text. Its `GER Categories` column has no populated values, so no GER badges appear for this semester; the field is available for future directory data.
- The prior import recorded 328 courses and 475 sections. Its source file and generated JSON are no longer available, so an exact row-by-row diff against that import cannot be reproduced. The refreshed workbook is the current Winter 2027 source.
- XLSX parsing exercised against a synthetic workbook containing shared strings, inline strings, numeric credits, a multi-line schedule, and a `TBA` row.
- `tsc -p tsconfig.netlify.json` and `biome check db/seed.ts` pass.
- The refreshed workbook has been dry-run through the converter only. Database reseeding is not part of this refresh verification; run `pnpm run db:seed` after reviewing the generated data.
- The scratch `.import/` directory is removed after a successful seed; only the local workbook and the database remain.

## Known Gaps

- Capacity and enrolled counts are not present in the directory, so both remain `0`.
- Prerequisite and antirequisite details are displayed as supplied and are not parsed or enforced.
- School, level, course ID, and course-area columns are not persisted.

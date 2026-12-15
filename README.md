# AuraIsHub

**Course scheduler + section trading platform. Built because registration is a mess.**

Pick your courses, generate conflict-free timetables based on your preferences, and trade sections with other students.

Website [aurais.netlify.app](https://aurais.netlify.app/)

Github [GitHub](https://github.com/moodynooby/Course-Market)

## Features

### Course Browser & Preferences

- Search and filter by subject; pick sections visually with a card layout
- Set time windows, gaps, morning vs afternoon, credit range, and day preferences
- Block specific instructors
- Deterministic schedule scoring ranks alternatives against your preferences

### Schedule View

- Calendar grid + list view
- Live conflict warnings and scoring
- Flip between multiple generated options

### Trading Board

- Post section swap requests, browse others'
- Online (Netlify + PostgreSQL) or local-only mode
- Open → pending → completed status tracking

### Rate My Professor

- Leave ratings and reviews for instructors
- See ratings while browsing sections so you know what you're signing up for

### Courses MCP Server & Agent Skills

AuraIsHub exposes a read-only, stateless **Streamable HTTP MCP server** scoped strictly to **semesters, courses, sections, schedule generation, conflict checking, and `.ics` export** (trading, Rate My Professor, and user profiles are excluded).

#### Connect via Streamable HTTP

Add the hosted endpoint to any MCP-compatible client (`mcp_config.json` for Antigravity, Cursor, Claude, VS Code, etc.):

```json
{
  "mcpServers": {
    "aurais-courses": {
      "url": "https://aurais.netlify.app/api/mcp"
    }
  }
}
```

Available MCP tools: `list_semesters`, `list_subjects`, `search_courses`, `get_course_details`, `check_section_conflicts`, `generate_schedules`, `export_schedule_ics`.

#### One-Line Skills Install (All Agents)

Install all 3 course-planning skills (`course-catalog-explorer`, `schedule-builder`, `elective-finder`) into any supported coding agent via the open [skills.sh](https://skills.sh) ecosystem:

```bash
npx skills add moodynooby/Course-Market
```

To install all skills non-interactively across all detected agents globally:

```bash
npx skills add moodynooby/Course-Market --all -g -y
```

## Architecture

### Frontend

```text
src/
├── components/       # Reusable UI and feature components
├── context/          # Auth, config, theme, and toast providers
├── hooks/            # Feature orchestration
├── pages/            # Route-level screens
├── services/         # API and search boundaries
├── types/            # Shared domain types
└── utils/            # Schedule, storage, export, and search helpers
```

### Backend & MCP

```text
netlify/functions/    # Serverless handlers (courses, mcp, professors, schedules, semesters, trades, user-profile)
api/                  # Vercel catch-all adapter (_adapter.ts, [...path].ts, index.ts)
mcp/                  # Courses-only Streamable HTTP MCP server
```

## Dev

```bash
pnpm run dev          # Vite + Netlify dev server
pnpm run build        # Production build
pnpm run preview      # Preview it
pnpm run lint         # Complete non-mutating quality gate
pnpm run lint:fix     # Apply Biome fixes
pnpm run test         # Unit tests
pnpm run typecheck    # TypeScript checks
```

### Database

```bash
pnpm run db:generate  # Generate migration
pnpm run db:check     # Check migration state
pnpm run db:push      # Apply schema changes
pnpm run db:studio    # Drizzle Studio GUI
pnpm run db:seed      # Seed the database
```

### Optional Push Notifications

Trade watch notifications use Firebase Cloud Messaging when `FCM_PROJECT_ID` and `FCM_SERVICE_ACCOUNT_JSON` are configured on the server; without them, trade updates still succeed and pushes no-op.

## Seeding

Requires `DATABASE_URL` (environment variable or `.env`) pointing at the PostgreSQL/Neon database.

After schema changes, apply them to the target database with `pnpm run db:push` before running or deploying code against updated columns.

### Step 1 — Course directory to JSON

The university course directory `.xlsx` is the source of truth; its `.csv` export is kept only for quick inspection. The converter accepts either format, uses the workbook's first worksheet for `.xlsx`, and validates section ids, weekdays, and time ranges before writing. It carries prerequisite and antirequisite text plus GER categories into the course catalog. These details are informational and do not affect schedule generation. When exactly one source is present at the repository root, it is detected automatically. If both `.xlsx` and `.csv` files share a basename, the workbook takes precedence; select a file explicitly with `--input` when multiple distinct directories are present.

```bash
python3 scripts/csv_to_semester_json.py \
  --semester-id Winter2027 \
  --semester-name "Winter Semester 2027"
```

This writes `.import/semesters/Winter2027.json` (gitignored import scratch file — the app reads courses from Postgres, not from JSON). Pass `--seed` to seed immediately after converting.

### Step 2 — Seed

```bash
pnpm run db:seed                                      # every file in .import/semesters/
pnpm run db:seed -- .import/semesters/Winter2027.json # one semester
```

Seeding creates or updates the `semesters` row first, then upserts courses and sections, deletes rows that no longer exist in the directory file, and verifies the final row counts. Upserts coalesce `prerequisites`, `antirequisites`, and `ger_categories` so older exports do not clear populated metadata. Capacity and enrolled counts default to `0` when absent from the directory, and `School`, `Level`, `Course ID`, `Term`, and `Course Area` columns are not persisted. Re-running is safe and leaves the database matching the file; the scratch JSON is deleted after a successful seed.

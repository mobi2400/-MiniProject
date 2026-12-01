# CareerPilot

CareerPilot is a job preparation app for students and early-career candidates. Bring a job posting and a CV to see which requirements your experience supports, where the evidence is weak or missing, and what to practice next. Each saved role keeps its own job description, CV versions, match report, and practice progress.

[Open CareerPilot](https://mini-project-nu-sable.vercel.app/) · [Local setup](#local-setup) · [Repository structure](#repository-structure)

## What you can do

| Feature | How it works |
| --- | --- |
| Find or add a job | Search with saved role preferences, import a supported public posting, or paste a job description. The import flow supports Greenhouse and Lever postings, eligible company pages, and selected portals through Tavily. |
| Upload and review a CV | Upload a PDF, DOCX, or TXT file up to 5 MB. CareerPilot keeps the original file and extracts numbered evidence lines. You can review and correct how lines are grouped. |
| Compare your CV | Review supported, partially supported, and missing requirements. Groq can draft the comparison when configured, and a manual editor lets you choose the requirements and supporting CV lines yourself. |
| Plan your preparation | Review required gaps, open curated resources where available, and work through practice tasks or portfolio ideas. Job keyword coverage appears separately from the CV match score. |
| Practice and track progress | Take the built-in SQL joins checks when the role qualifies, or record self-guided practice for requirements without a built-in check. The dashboard shows the next step for each saved role. |
| Review CV changes | Listing-backed preparations can preview tailored highlights tied to CV evidence or candidate confirmations. After the required practice, choose evidence to highlight and export it as plain text. You can also download the original file. |
| Manage your account | Sign in with email and password or configure Google sign-in. Update your profile, resume a saved role, or delete a preparation and its associated data. |

The CV match is an estimate of the evidence in the selected CV. Required qualifications carry twice the weight of preferred ones, and partial evidence earns half credit. Built-in checks and self-reported practice have their own progress rules.

## Local setup

Use Node.js 24.x, npm, and PostgreSQL. The included Compose file starts PostgreSQL 16 for local development. You can also use an existing PostgreSQL database or a Neon database.

1. Install the locked dependencies and, if using Docker for PostgreSQL, start the database.

   ```sh
   npm ci
   docker compose up -d postgres
   ```

2. Copy `.env.example` to `.env.local` (`cp .env.example .env.local` in a POSIX shell or `Copy-Item .env.example .env.local` in PowerShell). Set `DATABASE_URL` and `SESSION_SECRET`. For the included local Docker database, the connection URL is `postgres://postgres:postgres@localhost:5432/miniproject`.

   Generate a session secret and paste the output into `.env.local`.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

3. Apply the migrations and start Next.js.

   ```sh
   node --env-file=.env.local scripts/migrate.mjs
   npm run dev
   ```

4. Open [localhost:3000](http://localhost:3000), register, and complete your profile. To try the core flow without external API keys, add a job by pasting its description, upload a CV, and compare it manually.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by the application. |
| `SESSION_SECRET` | Server-side signing secret for sessions and Google sign-in state. |
| `DATABASE_URL_UNPOOLED` | Optional direct database connection preferred by the migration runner. Otherwise the runner uses `DATABASE_URL`. |
| `GROQ_API_KEY`, `GROQ_COMPARISON_MODEL` | Optional key and JSON-capable Groq model for AI-assisted CV comparisons. The comparison sends the job description and relevant CV excerpts to Groq. |
| `TAVILY_API_KEY` | Optional key for web job discovery and extraction from supported job portals. |
| `GREENHOUSE_BOARDS` | Optional board search configuration. Use comma-separated `token:Company Name` entries. |
| `APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google OAuth configuration. Register `<APP_URL>/auth/google/callback` as the redirect URI. See the [Google sign-in guide](docs/google-sign-in.md). |
| `TEST_DATABASE_URL` | Dedicated disposable PostgreSQL database for integration tests. The test helper falls back to `DATABASE_URL` when this is unset. |

Keep real credentials in local environment files or your hosting provider’s environment settings. Next.js loads `.env.local` for the app. The standalone migration script reads environment variables from its process, which is why the local command passes `--env-file` explicitly. When the variables are already exported, `npm run db:migrate` runs the same script.

## Repository structure

The project uses Next.js App Router, React, TypeScript, and PostgreSQL via `pg`. Most screens have a `page.tsx` for rendering, colocated `actions.ts` or `*-action.ts` files for server-side writes, and form components beside them. `route.ts` files handle HTTP endpoints such as OAuth and downloads. `[id]` is the ID of a saved preparation.

```text
app/                 Pages, route handlers, server actions, and styles
components/          Shared navigation, progress, loading, and form controls
lib/                 Database access, authentication, and domain logic
migrations/          Ordered SQL files for the PostgreSQL schema
scripts/             Database migration runner
tests/               Unit tests, database integration tests, and browser smoke tests
types/               Supplemental TypeScript declarations
docs/                Architecture notes, product design, and integration guides
docker-compose.yml   Local PostgreSQL service
.env.example         Environment variable template
features.json        Feature acceptance criteria and verification status
progress.txt         Development history, verification notes, and known issues
AGENTS.md            Repository workflow and contribution instructions
```

### Pages and user flows

| Path in `app/` | What lives there |
| --- | --- |
| `layout.tsx`, `page.tsx` | Root layout with session-aware navigation, plus the public landing page and sample CV match. |
| `account/`, `auth/google/` | Email and password entry, session actions, and Google OAuth start and callback routes. |
| `profile/`, `dashboard/` | Candidate details and career goal, then saved roles, role-specific progress, and the next preparation action. |
| `jobs/` | Search preferences, web and configured-board results, and actions to start preparing from a discovered listing. |
| `preparations/new/` | Posting URL import and pasted-description forms. |
| `preparations/[id]/setup/` | Job details, posting status, CV upload, and correction of imported job information or extracted evidence. |
| `preparations/[id]/analysis/` | Automatic and manual comparison, match summary, preparation resources, CV improvement suggestions, and keyword confirmations. |
| `preparations/[id]/offer/` | The Skill practice screen, with built-in check entry and self-guided practice marking. |
| `preparations/[id]/diagnostic/`, `preparations/[id]/reassessment/` | The initial skill check, guided feedback, and follow-up checks. |
| `preparations/[id]/tailored-cv/`, `preparations/[id]/revised-cv/` | Preview listing-specific draft highlights and choose evidence for the revised export after practice. |
| `preparations/[id]/cv-download/`, `preparations/[id]/delete/` | Owner-scoped original and revised downloads, plus the preparation deletion confirmation flow. |

If you’re working on the main preparation flow, start with these files.

- [`app/preparations/new/actions.ts`](app/preparations/new/actions.ts) saves a pasted description or imports a posting and starts a preparation.
- [`setup/cv-action.ts`](app/preparations/%5Bid%5D/setup/cv-action.ts) handles CV uploads and evidence corrections. [`setup/job-action.ts`](app/preparations/%5Bid%5D/setup/job-action.ts) saves corrections to the job details.
- [`analysis/actions.ts`](app/preparations/%5Bid%5D/analysis/actions.ts) runs and saves comparisons. [`analysis/compare-form.tsx`](app/preparations/%5Bid%5D/analysis/compare-form.tsx) manages the report views and edit draft, and [`analysis/comparison-result.tsx`](app/preparations/%5Bid%5D/analysis/comparison-result.tsx) renders the score and evidence groups.
- [`offer/actions.ts`](app/preparations/%5Bid%5D/offer/actions.ts) records or undoes self-guided practice. [`cv-download/route.ts`](app/preparations/%5Bid%5D/cv-download/route.ts) serves the original file or the selected revised highlights.

### Where to find the logic

| Area | Key files |
| --- | --- |
| Session and account data | [`lib/session.ts`](lib/session.ts) signs and verifies sessions. [`lib/google-oauth.ts`](lib/google-oauth.ts) handles OAuth state and token verification, and [`lib/google-account.ts`](lib/google-account.ts) maps a Google account to a candidate account. |
| Database and preparation state | [`lib/db.ts`](lib/db.ts) provides the PostgreSQL pool and query helpers. [`lib/preparations.ts`](lib/preparations.ts) manages saved roles and job versions. [`lib/preparation-view.ts`](lib/preparation-view.ts) assembles the current role, CV, report, and practice state. [`lib/journey.ts`](lib/journey.ts) determines the current and next steps. |
| Job import | [`lib/job-url.ts`](lib/job-url.ts) parses posting URLs. [`lib/job-url-import.ts`](lib/job-url-import.ts) selects the importer, and [`lib/company-job-posting.ts`](lib/company-job-posting.ts) extracts structured postings from company pages. |
| Job discovery | [`lib/job-sources.ts`](lib/job-sources.ts) handles configured Greenhouse boards. [`lib/tavily-jobs.ts`](lib/tavily-jobs.ts) handles web discovery, caching, and search quota. [`lib/job-listing.ts`](lib/job-listing.ts) handles saved listing data. |
| CV extraction and persistence | [`lib/cv-extract.ts`](lib/cv-extract.ts) validates and extracts supported files. [`lib/cv-text.ts`](lib/cv-text.ts) builds evidence lines and [`lib/cv.ts`](lib/cv.ts) manages CV versions. |
| CV scoring and keywords | [`lib/cv-fit.ts`](lib/cv-fit.ts) validates requirements and calculates the weighted score. [`lib/ai-comparison.ts`](lib/ai-comparison.ts) calls Groq, [`lib/job-analysis.ts`](lib/job-analysis.ts) validates the returned analysis, and [`lib/requirement-suggestions.ts`](lib/requirement-suggestions.ts) finds candidates for manual comparison. [`lib/ats-keywords.ts`](lib/ats-keywords.ts) and [`lib/keyword-confirmations.ts`](lib/keyword-confirmations.ts) handle keyword coverage and user confirmations. |
| Practice and resources | [`lib/preparation-plan.ts`](lib/preparation-plan.ts) maps gaps to tasks, resources, and project ideas. [`lib/training-bank.ts`](lib/training-bank.ts) holds the built-in SQL joins questions, and [`lib/training.ts`](lib/training.ts) tracks attempts and readiness. |
| CV output | [`lib/tailored-cv.ts`](lib/tailored-cv.ts) builds and stores evidence-backed draft suggestions. [`lib/cv-revision.ts`](lib/cv-revision.ts) selects and renders highlights for export. |
| Shared UI | [`components/AppHeader.tsx`](components/AppHeader.tsx) contains the navigation shell, [`components/JourneyBar.tsx`](components/JourneyBar.tsx) renders the preparation stepper, and [`components/RouteLoading.tsx`](components/RouteLoading.tsx) provides route loading feedback. Styles are in `app/globals.css`, `app/workspace.css`, `app/landing.css`, and `app/dashboard/dashboard.css`. |

## Database and tests

The [migration runner](scripts/migrate.mjs) applies pending `.sql` files from [`migrations/`](migrations/) in filename order and records each full filename in `schema_migrations`. Apply pending migrations to the database used by the target deployment before testing schema-dependent flows such as Google sign-in and saved practice progress. See the [database notes](docs/database.md) for more context.

```sh
npm run lint
npm run typecheck
npm run build
```

To run unit and database integration tests, create a separate test database and set `TEST_DATABASE_URL` before running `npm test`. The integration tests drop and recreate the test database’s `public` schema. Use an empty, disposable database dedicated to testing.

For the local Docker database, create the test database once.

```sh
docker compose exec postgres createdb -U postgres miniproject_test
```

In PowerShell, set the URL for the current session and run the tests.

```powershell
$env:TEST_DATABASE_URL = 'postgres://postgres:postgres@localhost:5432/miniproject_test'
npm test
```

In Bash or Zsh, pass the URL to the test command.

```sh
TEST_DATABASE_URL='postgres://postgres:postgres@localhost:5432/miniproject_test' npm test
```

The [browser smoke tests](tests/browser/) cover workspace navigation, the manual preparation journey, and the job-link journey. They use Chrome and a separately installed `playwright-core`. Point `CAREERPILOT_TEST_TOOLS` to the directory containing that installation and `CAREERPILOT_E2E_URL` to the running local app. [`job-services-fixture.cjs`](tests/browser/job-services-fixture.cjs) simulates provider responses for synthetic job-link tests.

With the browser test environment configured, run the manual journey with `node tests/browser/preparation-flow-smoke.mjs`.

## Further reading

- [Product design](docs/product.md) and [candidate journey](docs/cv-and-training-workflow.md)
- [Application architecture](docs/architecture.md) and [UI design](docs/application-ui.md)
- [CV extraction and scoring](docs/ai-cv-parsing-and-scoring.md) and [skill practice](docs/training-engine.md)
- [Feature acceptance criteria](features.json) and [development progress](progress.txt)

This is a part of a mini project for univeristy, developed jointly by students of SMVIT CSE dept:

N Ram Srujan Raj
Mohd. Mobasshir Shakil Khan
Mohd. Saqlain
Rishikesh Chandra


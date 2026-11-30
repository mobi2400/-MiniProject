# Database Setup and Migrations

This project uses PostgreSQL (hosted on Neon for production and preview environments, or running locally via Docker or a local PostgreSQL server).

## Local Development with Docker

To run PostgreSQL locally using Docker:

```bash
docker compose up -d
```

This starts a PostgreSQL 16 container with:
- Port: `5432`
- User: `postgres`
- Password: `postgres`
- Database: `miniproject`
- Connection URL: `postgres://postgres:postgres@localhost:5432/miniproject`

Set `DATABASE_URL` in your `.env`:
```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/miniproject
```

## Running Migrations

Database schema migrations are stored as SQL files in `migrations/` and managed with `scripts/migrate.mjs`.

To run migrations:
```bash
npm run db:migrate
```

The runner:
- Uses `DATABASE_URL_UNPOOLED` if set, otherwise falls back to `DATABASE_URL`.
- Tracks executed migrations in the `schema_migrations` table.
- Executes each pending migration inside an isolated transaction.
- Is idempotent; running it multiple times safely skips already applied migrations.

## Vercel Project Settings

Configure the following in the Vercel project dashboard:
- **Node.js Version**: 24.x
- **Framework Preset**: Next.js
- **Build Command**: `next build` (keep default; migrations run separately)
- **Install Command**: `npm ci`

## Neon Configuration & Branches

- Create the Neon database via the Vercel Marketplace integration, or directly on [neon.tech](https://neon.tech).
- Maintain dedicated database branches on Neon:
  - **Production branch**: Connected to the Vercel `Production` environment.
  - **Preview branch**: Connected to the Vercel `Preview` environment. Do not share one database branch between environments.
- Use the direct/unpooled connection string (`DATABASE_URL_UNPOOLED`) to run migrations against the target Neon branch prior to deployment:
  ```bash
  DATABASE_URL_UNPOOLED=... npm run db:migrate
  ```

## Environment Variables Reference

Configure these in Vercel for each environment (Production and Preview):
- `DATABASE_URL`: Pooled connection string from Neon (host contains `-pooler`). Used by the runtime application.
- `DATABASE_URL_UNPOOLED`: Direct (unpooled) connection string. Used for running migrations.
- `SESSION_SECRET`: 32+ random base64url bytes (unique per environment). Generate with:
  ```bash
  node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
  ```
- `GROQ_API_KEY`: (Optional) Groq API key if AI comparison features are used.
- `GROQ_COMPARISON_MODEL`: (Optional) Groq model name that supports JSON output mode.
- `GREENHOUSE_BOARDS`: (Optional) Comma-separated Greenhouse job board tokens.
- `TAVILY_API_KEY`: (Optional) Enables web discovery and extraction for recognized individual portal links. Greenhouse and Lever imports use their public job board APIs.

## Candidate UI smoke tests

Use a disposable local database separate from the one used by `npm test`. Run migrations and start the app on port 3101. Install `playwright-core` in a temporary directory and set `CAREERPILOT_TEST_TOOLS` to that directory. Set `CAREERPILOT_BROWSER` if Chrome is installed at a nonstandard path.

- Run `node tests/browser/workspace-smoke.mjs` to check global navigation, scoped dashboard results, keyboard use, and reduced motion.
- Run `node tests/browser/preparation-flow-smoke.mjs` to check landing, registration, profile, job and CV setup, comparison, practice, revised CV download, and return navigation. Set `CAREERPILOT_UI_SCREENSHOTS` to capture visual checkpoints.
- For `node tests/browser/job-link-smoke.mjs`, start the app process with `GROQ_API_KEY`, `GROQ_COMPARISON_MODEL`, and `TAVILY_API_KEY` set to `local-e2e-fixture` and `NODE_OPTIONS=--require=./tests/browser/job-services-fixture.cjs`. The fixture exercises URL import, web discovery, and structured comparison with synthetic data.

To check a live provider, start the local app with real provider configuration without the fixture preload. Run the job-link smoke test with `CAREERPILOT_E2E_LIVE_JOB_URL` set to an individual posting that explicitly asks for SQL reporting. The runner uses a synthetic CV and checks the resulting score and saved report.

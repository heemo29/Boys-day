# Boys' Day

Shared mobile web app for Hayden and Taylor to run the weekday rhythm for Roman (3) and Rhys (1).

Locally, state lives in SQLite. On Render, set `DATABASE_URL` and the same app state is stored in PostgreSQL so it survives web-service restarts.

## Run

```bash
npm start
```

Then open `http://localhost:3847`. On a phone, use **Add to Home Screen**.

## Render

- Build: `npm install`
- Start: `npm start`
- Health check: `/api/health`
- Set `DATABASE_URL` to the Render Postgres connection string

`/api/health` reports `backend: "postgres"` or `backend: "sqlite"`.

## Tabs

- **Today** — weekday rhythm, daily log, activity log
- **Toy Bins** — 5 enrichment bins, high-shelf Roman 11:30 box, 3 meeting-only bins
- **Ideas** — Future-Man curriculum and Rhys parallel play
- **Week** — Mon–Fri daily-log summary and **Copy Weekly Report for Boys' Day**

## Weekly report

`GET /api/weekly-report?date=YYYY-MM-DD` returns JSON. Add `format=text` for plain text.

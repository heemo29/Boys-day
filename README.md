# Boys' Day

Shared mobile web app for Hayden and Taylor to run the weekday rhythm for Roman (3) and Rhys (1).

Each calendar date already has a concrete plan. Open Today, follow the time blocks, and tap Swap only if you need a different idea.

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

- **Today** — automatic daily plan, Swap on the five picked slots, checkboxes, and Wrap Up Today
- **Bins** — Active Now, Roman 11:30 Box, Meeting-Only, and In Storage
- **Week** — Mon–Fri screen-free dots and **Copy Weekly Report for Boys' Day**

Use the `‹` `›` controls on Today to peek at another date, including Monday Dec 21 during the weekend.

## Weekly report

`GET /api/weekly-report?date=YYYY-MM-DD` returns JSON. Add `format=text` for plain text.

import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { createStore, storageBackend } from "./db.js";
import {
  DEFAULT_BINS,
  DEFAULT_CHECKLIST,
  DEFAULT_IDEAS,
  IDEA_CATEGORIES,
  LESSON_RESULTS,
  LOG_KINDS,
  PARENTS,
  ROLLOUT,
  SCREEN_HELD_CHOICES,
  SCREEN_STATUSES,
} from "./seed.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC = join(ROOT, "public");
const DATA_DIR = join(ROOT, "data");
const PORT = Number(process.env.PORT) || 3847;
const SEED_VERSION = "2";

const store = await createStore(DATA_DIR);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function nowIso() {
  return new Date().toISOString();
}

function todayFallback() {
  return new Date().toISOString().slice(0, 10);
}

function isDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

async function getMeta(key) {
  const row = await store.get("SELECT value FROM meta WHERE key = ?", [key]);
  return row ? row.value : null;
}

async function setMeta(key, value) {
  await store.run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, String(value)]
  );
}

async function getRev() {
  return Number((await getMeta("rev")) || 0);
}

async function bumpRev() {
  const next = (await getRev()) + 1;
  await setMeta("rev", next);
  return next;
}

async function insertSeedBinsAndIdeas() {
  const created = nowIso();
  await store.run("DELETE FROM bins");
  await store.run("DELETE FROM ideas WHERE custom = 0");

  for (const bin of DEFAULT_BINS) {
    await store.run(
      `INSERT INTO bins (id, name, contents, section, kind, meeting_status, last_rotated, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        bin.name,
        bin.contents,
        bin.section,
        bin.kind,
        bin.kind === "meeting" ? "stashed" : null,
        created.slice(0, 10),
        created,
      ]
    );
  }

  for (const idea of DEFAULT_IDEAS) {
    await store.run(
      `INSERT INTO ideas (id, title, detail, category, custom, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
      [randomUUID(), idea.title, idea.detail, idea.category, created]
    );
  }
}

async function insertChecklist(date, created = nowIso()) {
  for (const [index, item] of DEFAULT_CHECKLIST.entries()) {
    await store.run(
      `INSERT INTO checklist (id, date, slot, title, done, sort, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
      [randomUUID(), date, item.slot, item.title, index, created]
    );
  }
}

async function seedIfNeeded() {
  if ((await getMeta("seeded")) === "1" && (await getMeta("seed_version")) === SEED_VERSION) {
    return;
  }

  if ((await getMeta("seeded")) !== "1") {
    await insertSeedBinsAndIdeas();
    await setMeta("seeded", "1");
    await setMeta("rev", "1");
  } else {
    await insertSeedBinsAndIdeas();
    await store.run("UPDATE days SET screen_status = 'held' WHERE screen_status = 'screen-free'");
    const dates = await store.all("SELECT date FROM days");
    for (const row of dates) {
      await store.run("DELETE FROM checklist WHERE date = ?", [row.date]);
      await insertChecklist(row.date);
    }
    await bumpRev();
  }

  await setMeta("seed_version", SEED_VERSION);
}

async function ensureDay(date) {
  const existing = await store.get("SELECT date FROM days WHERE date = ?", [date]);
  if (existing) return;
  const created = nowIso();
  await store.run("INSERT INTO days (date, screen_status, updated_at) VALUES (?, NULL, ?)", [
    date,
    created,
  ]);
  await insertChecklist(date, created);
}

function mapChecklist(row) {
  return {
    id: row.id,
    date: row.date,
    slot: row.slot || "",
    title: row.title,
    done: Boolean(Number(row.done)),
    sort: Number(row.sort),
    createdAt: row.created_at,
  };
}

function mapLog(row) {
  return {
    id: row.id,
    date: row.date,
    kind: row.kind,
    note: row.note || "",
    parent: row.parent,
    createdAt: row.created_at,
  };
}

function mapBin(row) {
  return {
    id: row.id,
    name: row.name,
    contents: row.contents,
    section: row.section,
    kind: row.kind || (row.section === "meeting" ? "meeting" : "enrichment"),
    meetingStatus: row.meeting_status,
    lastRotated: row.last_rotated,
    createdAt: row.created_at,
  };
}

function mapIdea(row) {
  return {
    id: row.id,
    title: row.title,
    detail: row.detail || "",
    category: row.category,
    custom: Boolean(Number(row.custom)),
    createdAt: row.created_at,
  };
}

function emptyDailyLog(date) {
  return {
    date,
    parent: null,
    screenHeld: null,
    romanLesson: null,
    worked: "",
    friction: "",
    rhysNote: "",
    binSwapNeeded: false,
    binSwapNote: "",
    updatedAt: null,
  };
}

function mapDailyLog(row, date) {
  if (!row) return emptyDailyLog(date);
  return {
    date: row.date,
    parent: row.parent,
    screenHeld: row.screen_held,
    romanLesson: row.roman_lesson,
    worked: row.worked || "",
    friction: row.friction || "",
    rhysNote: row.rhys_note || "",
    binSwapNeeded: Boolean(Number(row.bin_swap_needed)),
    binSwapNote: row.bin_swap_note || "",
    updatedAt: row.updated_at,
  };
}

function screenStatusFromHeld(held) {
  if (held === "yes") return "held";
  if (held === "partial") return "partial";
  if (held === "screens") return "screens";
  return null;
}

function weekdayIndex(date) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function addDays(date, amount) {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + amount));
  return next.toISOString().slice(0, 10);
}

function mondayOf(date) {
  const day = weekdayIndex(date);
  const offset = day === 0 ? -6 : 1 - day;
  return addDays(date, offset);
}

function weekdaysOf(date) {
  const monday = mondayOf(date);
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
}

function phaseFor(date) {
  if (date < ROLLOUT.pilotStart) {
    return {
      id: "upcoming",
      label: "Before pilot",
      detail: "Pilot Week starts Mon Dec 21.",
    };
  }
  if (date >= ROLLOUT.pilotStart && date <= ROLLOUT.pilotEnd) {
    return {
      id: "pilot",
      label: "Pilot Week",
      detail: "Mon Dec 21 – Wed Dec 23, 2026",
    };
  }
  if (date >= ROLLOUT.offStart && date <= ROLLOUT.offEnd) {
    return {
      id: "off",
      label: "Off",
      detail: "Christmas / vacation · Dec 24 – Jan 3",
    };
  }
  return {
    id: "full",
    label: "Full program",
    detail: "5-day weekly program · launched Mon Jan 4, 2027",
  };
}

async function daySummary(date) {
  const day = await store.get("SELECT * FROM days WHERE date = ?", [date]);
  const daily = mapDailyLog(
    await store.get("SELECT * FROM daily_logs WHERE date = ?", [date]),
    date
  );
  const checklist = await store.all("SELECT done FROM checklist WHERE date = ?", [date]);
  const logs = await store.all("SELECT id FROM logs WHERE date = ?", [date]);
  const done = checklist.filter((item) => Number(item.done)).length;
  const screenStatus = daily.screenHeld
    ? screenStatusFromHeld(daily.screenHeld)
    : day?.screen_status === "screen-free"
      ? "held"
      : day?.screen_status || null;
  return {
    date,
    screenStatus,
    checklistDone: done,
    checklistTotal: checklist.length,
    logCount: logs.length,
    weekday: weekdayIndex(date),
    dailyLog: daily,
  };
}

function heldLabel(status) {
  if (status === "held" || status === "yes") return "Held";
  if (status === "partial") return "Partial";
  if (status === "screens") return "Screens Used";
  return "Unset";
}

function lessonLabel(value) {
  if (value === "nailed") return "Nailed";
  if (value === "working") return "Working";
  if (value === "struggled") return "Struggled";
  return "Unset";
}

function formatReportDate(date) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

async function buildWeeklyReport(date) {
  const weekDates = weekdaysOf(date);
  const phase = phaseFor(date);
  const days = [];
  for (const dayDate of weekDates) {
    await ensureDay(dayDate);
    days.push(await daySummary(dayDate));
  }

  const lines = [
    "Boys' Day Weekly Report",
    `Week of ${formatReportDate(weekDates[0])} – ${formatReportDate(weekDates[4])}`,
    `Phase: ${phase.label} · ${phase.detail}`,
    "",
  ];

  for (const day of days) {
    const log = day.dailyLog;
    lines.push(formatReportDate(day.date));
    lines.push(`Screen-free: ${heldLabel(day.screenStatus)}`);
    lines.push(`Roman 11:30: ${lessonLabel(log.romanLesson)}`);
    lines.push(`What worked: ${log.worked || "—"}`);
    lines.push(`Friction: ${log.friction || "—"}`);
    lines.push(`Rhys: ${log.rhysNote || "—"}`);
    lines.push(`Bin swap: ${log.binSwapNeeded ? log.binSwapNote || "Yes" : "No"}`);
    if (log.parent) lines.push(`Logged by: ${log.parent}`);
    lines.push("");
  }

  lines.push("Use this report to generate next week's progressive Boys' Day plan.");
  const text = lines.join("\n").trim() + "\n";
  return {
    start: weekDates[0],
    end: weekDates[4],
    phase,
    days,
    text,
  };
}

async function buildState(date) {
  await ensureDay(date);
  const day = await store.get("SELECT * FROM days WHERE date = ?", [date]);
  const checklist = (
    await store.all("SELECT * FROM checklist WHERE date = ? ORDER BY sort ASC, created_at ASC", [
      date,
    ])
  ).map(mapChecklist);
  const logs = (
    await store.all("SELECT * FROM logs WHERE date = ? ORDER BY created_at DESC", [date])
  ).map(mapLog);
  const dailyLog = mapDailyLog(
    await store.get("SELECT * FROM daily_logs WHERE date = ?", [date]),
    date
  );
  const weekDates = weekdaysOf(date);
  const weekDays = [];
  for (const weekDate of weekDates) {
    weekDays.push(await daySummary(weekDate));
  }
  const historyRows = await store.all(
    `SELECT date FROM days
     WHERE date <= ?
     ORDER BY date DESC
     LIMIT 21`,
    [date]
  );
  const history = [];
  for (const row of historyRows) {
    const summary = await daySummary(row.date);
    const dayLogs = (
      await store.all("SELECT * FROM logs WHERE date = ? ORDER BY created_at DESC", [row.date])
    ).map(mapLog);
    const dayChecklist = (
      await store.all(
        "SELECT * FROM checklist WHERE date = ? ORDER BY sort ASC, created_at ASC",
        [row.date]
      )
    ).map(mapChecklist);
    history.push({ ...summary, logs: dayLogs, checklist: dayChecklist });
  }

  return {
    rev: await getRev(),
    today: date,
    backend: storageBackend(),
    family: {
      parents: PARENTS,
      kids: ["Roman (3)", "Rhys (1)"],
    },
    phase: phaseFor(date),
    rollout: ROLLOUT,
    day: {
      date,
      screenStatus: dailyLog.screenHeld
        ? screenStatusFromHeld(dailyLog.screenHeld)
        : day.screen_status === "screen-free"
          ? "held"
          : day.screen_status,
      checklist,
      logs,
      dailyLog,
    },
    week: {
      start: weekDates[0],
      end: weekDates[4],
      days: weekDays,
    },
    bins: (await store.all("SELECT * FROM bins ORDER BY created_at ASC")).map(mapBin),
    ideas: (await store.all("SELECT * FROM ideas ORDER BY custom ASC, created_at ASC")).map(mapIdea),
    history,
    catalogs: {
      logKinds: LOG_KINDS,
      ideaCategories: IDEA_CATEGORIES,
      screenStatuses: SCREEN_STATUSES,
      screenHeldChoices: SCREEN_HELD_CHOICES,
      lessonResults: LESSON_RESULTS,
    },
  };
}

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function text(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) {
        resolveBody({});
        return;
      }
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function cleanText(value, max = 200) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, max);
}

function requestDate(url, body) {
  const fromQuery = url.searchParams.get("date");
  if (isDate(fromQuery)) return fromQuery;
  if (isDate(body?.date)) return body.date;
  return todayFallback();
}

function kindForSection(section) {
  if (section === "meeting") return "meeting";
  if (section === "high-shelf") return "high-shelf";
  return "enrichment";
}

async function handleApi(req, res, url) {
  const method = req.method || "GET";
  const path = url.pathname;

  if (method === "GET" && path === "/api/health") {
    json(res, 200, {
      ok: true,
      backend: storageBackend(),
      rev: await getRev(),
    });
    return;
  }

  if (method === "GET" && path === "/api/rev") {
    json(res, 200, { rev: await getRev() });
    return;
  }

  if (method === "GET" && path === "/api/state") {
    const date = requestDate(url, {});
    json(res, 200, await buildState(date));
    return;
  }

  if (method === "GET" && path === "/api/weekly-report") {
    const date = requestDate(url, {});
    const report = await buildWeeklyReport(date);
    if (url.searchParams.get("format") === "text") {
      text(res, 200, report.text);
      return;
    }
    json(res, 200, report);
    return;
  }

  let body = {};
  if (method !== "GET" && method !== "HEAD") {
    try {
      body = await readBody(req);
    } catch (error) {
      json(res, 400, { error: error.message });
      return;
    }
  }

  const date = requestDate(url, body);

  try {
    if (method === "POST" && path === "/api/day/status") {
      const status = body.status;
      if (status !== null && !SCREEN_STATUSES.includes(status)) {
        json(res, 400, { error: "Invalid screen status" });
        return;
      }
      await ensureDay(date);
      await store.run("UPDATE days SET screen_status = ?, updated_at = ? WHERE date = ?", [
        status,
        nowIso(),
        date,
      ]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    if (method === "POST" && path === "/api/daily-log") {
      const parent = body.parent;
      if (parent && !PARENTS.includes(parent)) {
        json(res, 400, { error: "Parent must be Hayden or Taylor" });
        return;
      }
      const screenHeld = body.screenHeld ?? null;
      if (screenHeld !== null && !SCREEN_HELD_CHOICES.includes(screenHeld)) {
        json(res, 400, { error: "Invalid screen-free result" });
        return;
      }
      const romanLesson = body.romanLesson ?? null;
      if (romanLesson !== null && !LESSON_RESULTS.includes(romanLesson)) {
        json(res, 400, { error: "Invalid lesson result" });
        return;
      }
      await ensureDay(date);
      const existing = mapDailyLog(
        await store.get("SELECT * FROM daily_logs WHERE date = ?", [date]),
        date
      );
      const next = {
        parent: parent || existing.parent,
        screenHeld: body.screenHeld !== undefined ? screenHeld : existing.screenHeld,
        romanLesson: body.romanLesson !== undefined ? romanLesson : existing.romanLesson,
        worked: body.worked !== undefined ? cleanText(body.worked, 240) : existing.worked,
        friction: body.friction !== undefined ? cleanText(body.friction, 240) : existing.friction,
        rhysNote: body.rhysNote !== undefined ? cleanText(body.rhysNote, 240) : existing.rhysNote,
        binSwapNeeded:
          body.binSwapNeeded !== undefined ? Boolean(body.binSwapNeeded) : existing.binSwapNeeded,
        binSwapNote:
          body.binSwapNote !== undefined ? cleanText(body.binSwapNote, 160) : existing.binSwapNote,
      };
      await store.run(
        `INSERT INTO daily_logs (
           date, parent, screen_held, roman_lesson, worked, friction, rhys_note,
           bin_swap_needed, bin_swap_note, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET
           parent = excluded.parent,
           screen_held = excluded.screen_held,
           roman_lesson = excluded.roman_lesson,
           worked = excluded.worked,
           friction = excluded.friction,
           rhys_note = excluded.rhys_note,
           bin_swap_needed = excluded.bin_swap_needed,
           bin_swap_note = excluded.bin_swap_note,
           updated_at = excluded.updated_at`,
        [
          date,
          next.parent,
          next.screenHeld,
          next.romanLesson,
          next.worked,
          next.friction,
          next.rhysNote,
          next.binSwapNeeded ? 1 : 0,
          next.binSwapNote,
          nowIso(),
        ]
      );
      await store.run("UPDATE days SET screen_status = ?, updated_at = ? WHERE date = ?", [
        screenStatusFromHeld(next.screenHeld),
        nowIso(),
        date,
      ]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    if (method === "POST" && path === "/api/checklist") {
      const title = cleanText(body.title, 160);
      const slot = cleanText(body.slot || "", 24);
      if (!title) {
        json(res, 400, { error: "Title required" });
        return;
      }
      await ensureDay(date);
      const maxSortRow = await store.get(
        "SELECT COALESCE(MAX(sort), -1) AS max_sort FROM checklist WHERE date = ?",
        [date]
      );
      await store.run(
        `INSERT INTO checklist (id, date, slot, title, done, sort, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [randomUUID(), date, slot, title, Number(maxSortRow.max_sort) + 1, nowIso()]
      );
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    const checklistMatch = path.match(/^\/api\/checklist\/([^/]+)$/);
    if (checklistMatch && method === "PATCH") {
      const item = await store.get("SELECT * FROM checklist WHERE id = ?", [checklistMatch[1]]);
      if (!item) {
        json(res, 404, { error: "Item not found" });
        return;
      }
      const title = body.title !== undefined ? cleanText(body.title, 160) : item.title;
      const slot = body.slot !== undefined ? cleanText(body.slot, 24) : item.slot;
      const done = body.done !== undefined ? (body.done ? 1 : 0) : item.done;
      if (!title) {
        json(res, 400, { error: "Title required" });
        return;
      }
      await store.run("UPDATE checklist SET title = ?, slot = ?, done = ? WHERE id = ?", [
        title,
        slot,
        done,
        item.id,
      ]);
      await store.run("UPDATE days SET updated_at = ? WHERE date = ?", [nowIso(), item.date]);
      await bumpRev();
      json(res, 200, await buildState(date || item.date));
      return;
    }

    if (checklistMatch && method === "DELETE") {
      const item = await store.get("SELECT * FROM checklist WHERE id = ?", [checklistMatch[1]]);
      if (!item) {
        json(res, 404, { error: "Item not found" });
        return;
      }
      await store.run("DELETE FROM checklist WHERE id = ?", [item.id]);
      await bumpRev();
      json(res, 200, await buildState(date || item.date));
      return;
    }

    if (method === "POST" && path === "/api/checklist/reset") {
      await ensureDay(date);
      await store.run("DELETE FROM checklist WHERE date = ?", [date]);
      await insertChecklist(date);
      await store.run("UPDATE days SET updated_at = ? WHERE date = ?", [nowIso(), date]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    if (method === "POST" && path === "/api/logs") {
      const kind = cleanText(body.kind, 80);
      const parent = body.parent;
      const note = cleanText(body.note || "", 160);
      if (!kind) {
        json(res, 400, { error: "Activity required" });
        return;
      }
      if (!PARENTS.includes(parent)) {
        json(res, 400, { error: "Parent must be Hayden or Taylor" });
        return;
      }
      await ensureDay(date);
      await store.run(
        `INSERT INTO logs (id, date, kind, note, parent, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [randomUUID(), date, kind, note, parent, nowIso()]
      );
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    const logMatch = path.match(/^\/api\/logs\/([^/]+)$/);
    if (logMatch && method === "DELETE") {
      const entry = await store.get("SELECT * FROM logs WHERE id = ?", [logMatch[1]]);
      if (!entry) {
        json(res, 404, { error: "Log not found" });
        return;
      }
      await store.run("DELETE FROM logs WHERE id = ?", [entry.id]);
      await bumpRev();
      json(res, 200, await buildState(date || entry.date));
      return;
    }

    if (method === "POST" && path === "/api/bins") {
      const name = cleanText(body.name, 80);
      const contents = cleanText(body.contents || "", 280);
      const section = body.section;
      if (!name) {
        json(res, 400, { error: "Bin name required" });
        return;
      }
      if (!["active", "storage", "meeting", "high-shelf"].includes(section)) {
        json(res, 400, { error: "Invalid bin section" });
        return;
      }
      const kind = kindForSection(section);
      await store.run(
        `INSERT INTO bins (id, name, contents, section, kind, meeting_status, last_rotated, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          randomUUID(),
          name,
          contents,
          section,
          kind,
          kind === "meeting" ? "stashed" : null,
          date,
          nowIso(),
        ]
      );
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    const binMatch = path.match(/^\/api\/bins\/([^/]+)$/);
    if (binMatch && method === "PATCH") {
      const bin = await store.get("SELECT * FROM bins WHERE id = ?", [binMatch[1]]);
      if (!bin) {
        json(res, 404, { error: "Bin not found" });
        return;
      }
      const name = body.name !== undefined ? cleanText(body.name, 80) : bin.name;
      const contents = body.contents !== undefined ? cleanText(body.contents, 280) : bin.contents;
      if (!name) {
        json(res, 400, { error: "Bin name required" });
        return;
      }
      await store.run("UPDATE bins SET name = ?, contents = ? WHERE id = ?", [
        name,
        contents,
        bin.id,
      ]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    if (binMatch && method === "DELETE") {
      const bin = await store.get("SELECT * FROM bins WHERE id = ?", [binMatch[1]]);
      if (!bin) {
        json(res, 404, { error: "Bin not found" });
        return;
      }
      await store.run("DELETE FROM bins WHERE id = ?", [bin.id]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    const rotateMatch = path.match(/^\/api\/bins\/([^/]+)\/rotate$/);
    if (rotateMatch && method === "POST") {
      const bin = await store.get("SELECT * FROM bins WHERE id = ?", [rotateMatch[1]]);
      if (!bin) {
        json(res, 404, { error: "Bin not found" });
        return;
      }
      const kind = bin.kind || kindForSection(bin.section);
      if (kind !== "enrichment") {
        json(res, 400, { error: "Only enrichment bins rotate between Active and Storage" });
        return;
      }
      const next = bin.section === "active" ? "storage" : "active";
      await store.run("UPDATE bins SET section = ?, last_rotated = ? WHERE id = ?", [
        next,
        date,
        bin.id,
      ]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    const meetingMatch = path.match(/^\/api\/bins\/([^/]+)\/meeting$/);
    if (meetingMatch && method === "POST") {
      const bin = await store.get("SELECT * FROM bins WHERE id = ?", [meetingMatch[1]]);
      if (!bin) {
        json(res, 404, { error: "Bin not found" });
        return;
      }
      if ((bin.kind || bin.section) !== "meeting" && bin.section !== "meeting") {
        json(res, 400, { error: "Only meeting-only bins use this toggle" });
        return;
      }
      const next = bin.meeting_status === "in_use" ? "stashed" : "in_use";
      await store.run("UPDATE bins SET meeting_status = ? WHERE id = ?", [next, bin.id]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    if (method === "POST" && path === "/api/ideas") {
      const title = cleanText(body.title, 120);
      const detail = cleanText(body.detail || "", 240);
      const category = body.category;
      if (!title) {
        json(res, 400, { error: "Idea title required" });
        return;
      }
      if (!IDEA_CATEGORIES.includes(category)) {
        json(res, 400, { error: "Invalid category" });
        return;
      }
      await store.run(
        `INSERT INTO ideas (id, title, detail, category, custom, created_at)
         VALUES (?, ?, ?, ?, 1, ?)`,
        [randomUUID(), title, detail, category, nowIso()]
      );
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    const ideaAddMatch = path.match(/^\/api\/ideas\/([^/]+)\/add-to-today$/);
    if (ideaAddMatch && method === "POST") {
      const idea = await store.get("SELECT * FROM ideas WHERE id = ?", [ideaAddMatch[1]]);
      if (!idea) {
        json(res, 404, { error: "Idea not found" });
        return;
      }
      await ensureDay(date);
      const maxSortRow = await store.get(
        "SELECT COALESCE(MAX(sort), -1) AS max_sort FROM checklist WHERE date = ?",
        [date]
      );
      await store.run(
        `INSERT INTO checklist (id, date, slot, title, done, sort, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [randomUUID(), date, "", idea.title, Number(maxSortRow.max_sort) + 1, nowIso()]
      );
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    const ideaMatch = path.match(/^\/api\/ideas\/([^/]+)$/);
    if (ideaMatch && method === "DELETE") {
      const idea = await store.get("SELECT * FROM ideas WHERE id = ?", [ideaMatch[1]]);
      if (!idea) {
        json(res, 404, { error: "Idea not found" });
        return;
      }
      await store.run("DELETE FROM ideas WHERE id = ?", [idea.id]);
      await bumpRev();
      json(res, 200, await buildState(date));
      return;
    }

    json(res, 404, { error: "Not found" });
  } catch (error) {
    console.error(error);
    json(res, 500, { error: "Server error" });
  }
}

function safePublicPath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relative = decoded === "/" ? "/index.html" : decoded;
  const resolved = resolve(PUBLIC, `.${normalize(relative)}`);
  if (!resolved.startsWith(PUBLIC)) return null;
  return resolved;
}

function serveStatic(req, res, url) {
  const filePath = safePublicPath(url.pathname);
  if (!filePath || !existsSync(filePath) || !statSync(filePath).isFile()) {
    const fallback = join(PUBLIC, "index.html");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(readFileSync(fallback));
    return;
  }
  const type = MIME[extname(filePath)] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Cache-Control": type.startsWith("text/html") ? "no-store" : "public, max-age=60",
  });
  res.end(readFileSync(filePath));
}

await seedIfNeeded();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      json(res, 500, { error: "Server error" });
    }
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Boys' Day running at http://127.0.0.1:${PORT} (${storageBackend()})`);
});

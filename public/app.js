const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STATUS_LABELS = {
  held: "Held",
  "screen-free": "Held",
  partial: "Partial",
  screens: "Screens Used",
};
const HELD_TO_STATUS = {
  yes: "held",
  partial: "partial",
  screens: "screens",
};
const LESSON_LABELS = {
  nailed: "Nailed",
  working: "Working",
  struggled: "Struggled",
};
const PHASE_LINE = "Pilot Dec 21–23 · Off Dec 24–Jan 3 · Launch Jan 4";

const state = {
  tab: "today",
  data: null,
  rev: 0,
  parent: localStorage.getItem("boys-day-parent") || "Hayden",
  selectedDate: null,
  wrapOpen: false,
  busy: false,
  dailyDraft: null,
  reportText: "",
};

const view = document.getElementById("view");
const syncPill = document.getElementById("sync-pill");
const toastEl = document.getElementById("toast");

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(iso, amount) {
  const [y, m, d] = iso.split("-").map(Number);
  const next = new Date(y, m - 1, d + amount);
  return localDate(next);
}

function viewingDate() {
  return state.selectedDate || localDate();
}

function formatLongDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

function formatShortDate(iso) {
  if (!iso) return "Not rotated yet";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function toast(message) {
  toastEl.hidden = false;
  toastEl.textContent = message;
  clearTimeout(toastEl._timer);
  toastEl._timer = setTimeout(() => {
    toastEl.hidden = true;
  }, 1800);
}

function setSync(kind, label) {
  syncPill.className = `sync-dot${kind ? ` is-${kind}` : ""}`;
  syncPill.title = label;
  syncPill.setAttribute("aria-label", label);
}

function syncParentToggle() {
  document.querySelectorAll("[data-who]").forEach((button) => {
    button.classList.toggle("is-on", button.dataset.who === state.parent);
  });
}

async function api(path, options = {}) {
  const url = new URL(path, window.location.origin);
  if (!url.searchParams.has("date")) url.searchParams.set("date", viewingDate());
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : await response.text();
  if (!response.ok) {
    throw new Error((body && body.error) || "Request failed");
  }
  return body;
}

function dailyFromServer() {
  const log = state.data?.day?.dailyLog;
  return {
    parent: log?.parent || state.parent,
    screenHeld: log?.screenHeld || null,
    romanLesson: log?.romanLesson || null,
    worked: log?.worked || "",
    friction: log?.friction || "",
    rhysNote: log?.rhysNote || "",
    binSwapNeeded: Boolean(log?.binSwapNeeded),
    binSwapNote: log?.binSwapNote || "",
  };
}

function currentDaily() {
  return state.dailyDraft || dailyFromServer();
}

function wrapSaved() {
  const log = state.data?.day?.dailyLog;
  return Boolean(log?.updatedAt && (log.screenHeld || log.romanLesson || log.worked));
}

function isEditingForm() {
  const el = document.activeElement;
  if (!el) return false;
  return Boolean(el.closest("#wrap-up-form") || el.id === "wrap-note");
}

async function loadState({ quiet = false } = {}) {
  try {
    const data = await api("/api/state");
    state.data = data;
    state.rev = data.rev;
    if (!state.dailyDraft) state.dailyDraft = dailyFromServer();
    setSync("", "Live");
    if (!quiet || !isEditingForm()) render();
  } catch (error) {
    setSync("error", "Offline");
    if (!quiet) toast("Could not reach the shared list");
    console.error(error);
  }
}

async function mutate(path, options) {
  if (state.busy) return;
  state.busy = true;
  try {
    const data = await api(path, options);
    state.data = data;
    state.rev = data.rev;
    state.dailyDraft = dailyFromServer();
    setSync("", "Live");
    render();
  } catch (error) {
    toast(error.message);
    console.error(error);
  } finally {
    state.busy = false;
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function statusClass(status) {
  if (status === "held" || status === "screen-free" || status === "yes") return "is-free";
  if (status === "partial") return "is-partial";
  if (status === "screens") return "is-screens";
  return "";
}

function statusLabel(status) {
  return STATUS_LABELS[status] || "Unset";
}

function pickCard(pick, extra = "") {
  if (!pick?.idea) {
    return `<div class="pick-card"><p class="muted">No activity in this pool yet.</p></div>`;
  }
  return `
    <div class="pick-card">
      <div class="spread">
        <p class="pick-kicker">${escapeHtml(pick.label)}</p>
        <button class="swap-btn" data-swap="${escapeHtml(pick.slot)}" type="button">Swap</button>
      </div>
      ${extra}
      <strong class="pick-title">${escapeHtml(pick.idea.title)}</strong>
      <p class="muted">${escapeHtml(pick.idea.detail)}</p>
    </div>
  `;
}

function renderDateHeader() {
  const date = viewingDate();
  const isToday = date === localDate();
  return `
    <div class="date-header">
      <div class="date-switch">
        <button class="date-nav" data-shift-date="-1" type="button" aria-label="Previous day">‹</button>
        <div>
          <p class="date-line">${escapeHtml(formatLongDate(date))}</p>
          <p class="phase-line">${PHASE_LINE}</p>
        </div>
        <button class="date-nav" data-shift-date="1" type="button" aria-label="Next day">›</button>
      </div>
      ${isToday ? "" : `<button class="jump-today" data-jump-today type="button">Jump to Today</button>`}
    </div>
  `;
}

function blockMeta(item) {
  return `
    <div class="block-head">
      <button class="check-toggle" data-toggle="${item.id}" type="button" aria-label="Mark ${escapeHtml(item.title)} done">${item.done ? "✓" : ""}</button>
      <div>
        <p class="slot">${escapeHtml(item.slot)} · ${escapeHtml(item.title)}</p>
        ${item.done && item.checkedBy ? `<p class="checked-by">Checked by ${escapeHtml(item.checkedBy)}</p>` : ""}
      </div>
    </div>
  `;
}

function renderPlanBlock(item) {
  const { day } = state.data;
  const picks = day.picks || {};
  const doneClass = item.done ? "is-done" : "";

  if (item.slot === "8:30–11:30") {
    const bins = (day.activeBins || []).map((bin) => bin.name).join(" · ") || "No enrichment bins out";
    return `
      <article class="plan-card is-picked ${doneClass}">
        ${blockMeta(item)}
        ${pickCard(picks.helper)}
        ${pickCard(picks.rhys)}
        <div class="pick-card is-static">
          <p class="pick-kicker">Active Bins Out</p>
          ${
            (day.activeBins || []).length
              ? (day.activeBins || [])
                  .map((bin) => `<strong class="pick-title">${escapeHtml(bin.name)}</strong>`)
                  .join("")
              : `<strong class="pick-title">No enrichment bins out</strong>`
          }
        </div>
      </article>
    `;
  }

  if (item.slot === "11:30–12:30") {
    const box = day.highShelfBin;
    return `
      <article class="plan-card is-picked ${doneClass}">
        ${blockMeta(item)}
        ${pickCard(picks.lesson)}
        <div class="pick-card is-static">
          <p class="pick-kicker">Roman 11:30 Box</p>
          <strong class="pick-title">${escapeHtml(box?.name || "Roman 11:30 Box")}</strong>
          <p class="muted">High-shelf small-piece play — safe while Rhys sleeps</p>
        </div>
      </article>
    `;
  }

  if (item.slot === "1:30–5:00") {
    const meeting = picks.meeting;
    const binLine = meeting?.bin
      ? `<p class="bin-inline">${escapeHtml(meeting.bin.name)}</p>`
      : "";
    return `
      <article class="plan-card is-picked ${doneClass}">
        ${blockMeta(item)}
        <p class="muted block-detail">${escapeHtml(item.detail)}</p>
        ${pickCard(meeting, `${binLine}<p class="only-if">Only if calls overlap</p>`)}
      </article>
    `;
  }

  if (item.slot === "5:00–6:30") {
    return `
      <article class="plan-card is-picked ${doneClass}">
        ${blockMeta(item)}
        ${pickCard(picks.wrestling)}
      </article>
    `;
  }

  return `
    <article class="plan-card is-routine ${doneClass}">
      ${blockMeta(item)}
      <p class="block-detail">${escapeHtml(item.detail || item.title)}</p>
    </article>
  `;
}

function renderWrapUp() {
  const daily = currentDaily();
  const saved = wrapSaved();
  const badge = saved
    ? `<span class="save-badge">${escapeHtml(statusLabel(HELD_TO_STATUS[state.data.day.dailyLog.screenHeld] || state.data.day.screenStatus))}</span>`
    : "";

  return `
    <section class="card wrap-card">
      <button class="wrap-toggle" id="wrap-toggle" type="button">
        <span>Wrap Up Today</span>
        ${badge}
        <span class="wrap-chevron">${state.wrapOpen ? "▾" : "▸"}</span>
      </button>
      ${
        state.wrapOpen
          ? `<div id="wrap-up-form">
              <p class="field-label">Screen-free today?</p>
              <div class="chips">
                ${[
                  ["yes", "Held"],
                  ["partial", "Partial"],
                  ["screens", "Screens Used"],
                ]
                  .map(
                    ([value, label]) =>
                      `<button class="chip ${daily.screenHeld === value ? "is-on" : ""}" data-screen-held="${value}" type="button">${label}</button>`
                  )
                  .join("")}
              </div>
              <p class="field-label">Roman's 11:30 lesson?</p>
              <div class="chips">
                ${[
                  ["nailed", "Nailed"],
                  ["working", "Working"],
                  ["struggled", "Struggled"],
                ]
                  .map(
                    ([value, label]) =>
                      `<button class="chip ${daily.romanLesson === value ? "is-on" : ""}" data-lesson="${value}" type="button">${label}</button>`
                  )
                  .join("")}
              </div>
              <label class="field-label" for="wrap-note">What worked or caused friction?</label>
              <input class="note-input" id="wrap-note" maxlength="240" value="${escapeHtml(daily.worked)}" placeholder="Optional 1-line note" />
              <button class="primary" id="save-day" type="button">Save Day</button>
            </div>`
          : ""
      }
    </section>
  `;
}

function renderToday() {
  const { day } = state.data;
  return `
    <div class="stack">
      ${renderDateHeader()}
      <div class="plan-stack">
        ${day.checklist.map(renderPlanBlock).join("")}
      </div>
      ${renderWrapUp()}
    </div>
  `;
}

function renderBinCard(bin) {
  const canRotate = bin.kind === "enrichment";
  const rotateLabel = bin.section === "active" ? "Store" : "Put Out";
  return `
    <article class="bin-card">
      <div class="spread">
        <strong>${escapeHtml(bin.name)}</strong>
        ${
          bin.section === "meeting"
            ? `<span class="muted">${bin.meetingStatus === "in_use" ? "In Use" : "Stashed"}</span>`
            : ""
        }
      </div>
      ${bin.kind === "high-shelf" ? `<div class="safety-tag">High shelf — nap-time only</div>` : ""}
      <p class="muted" style="margin-top:6px">${escapeHtml(bin.contents || "No contents listed yet.")}</p>
      <div class="bin-actions">
        ${
          bin.section === "meeting"
            ? `<button class="meeting-toggle is-${bin.meetingStatus}" data-meeting="${bin.id}" type="button">${bin.meetingStatus === "in_use" ? "Stash" : "Put Out"}</button>`
            : canRotate
              ? `<button data-rotate="${bin.id}" type="button">${rotateLabel}</button>`
              : ""
        }
      </div>
    </article>
  `;
}

function renderBins() {
  const bins = state.data.bins;
  const enrichmentActive = bins.filter((bin) => bin.kind === "enrichment" && bin.section === "active");
  const enrichmentStorage = bins.filter((bin) => bin.kind === "enrichment" && bin.section === "storage");
  const highShelf = bins.filter((bin) => bin.kind === "high-shelf" || bin.section === "high-shelf");
  const meeting = bins.filter((bin) => bin.kind === "meeting" || bin.section === "meeting");

  return `
    <div class="stack">
      <section class="card">
        <h2>Active Now</h2>
        <p class="muted">The 2 enrichment bins currently out.</p>
        ${enrichmentActive.length ? enrichmentActive.map(renderBinCard).join("") : `<p class="empty">No enrichment bins out.</p>`}
      </section>
      <section class="card safety-card">
        <h2>Roman 11:30 Box</h2>
        <p class="muted">High shelf — nap-time only while Rhys sleeps.</p>
        ${highShelf.length ? highShelf.map(renderBinCard).join("") : `<p class="empty">No high-shelf box yet.</p>`}
      </section>
      <section class="card">
        <h2>Meeting-Only Bins</h2>
        <p class="muted">Overlapping calls only.</p>
        ${meeting.length ? meeting.map(renderBinCard).join("") : `<p class="empty">No meeting-only bins.</p>`}
      </section>
      <section class="card">
        <h2>In Storage</h2>
        <p class="muted">Ready to rotate in.</p>
        ${enrichmentStorage.length ? enrichmentStorage.map(renderBinCard).join("") : `<p class="empty">No enrichment bins in storage.</p>`}
      </section>
    </div>
  `;
}

function renderWeek() {
  const { week } = state.data;

  return `
    <div class="stack">
      <section class="card">
        <h2>This week</h2>
        <p class="muted">${escapeHtml(formatShortDate(week.start))} – ${escapeHtml(formatShortDate(week.end))}</p>
        <p class="muted" style="margin-top:6px">Screen-free status for each weekday.</p>
        <div class="dots" style="margin-top:12px">
          ${week.days
            .map((item) => {
              const label = WEEKDAY_LABELS[item.weekday];
              return `
                <div class="dot ${statusClass(item.screenStatus)} ${item.date === viewingDate() ? "is-today" : ""}">
                  <span>${label}</span>
                  <span class="mark"></span>
                  <span>${escapeHtml(statusLabel(item.screenStatus))}</span>
                </div>`;
            })
            .join("")}
        </div>
      </section>

      <section class="card">
        <h2>Logged days</h2>
        ${week.days
          .map((item) => {
            const log = item.dailyLog || {};
            const saved = Boolean(log.updatedAt);
            return `
              <article class="history-card">
                <div class="spread">
                  <strong>${escapeHtml(formatLongDate(item.date))}</strong>
                  <span class="muted">${escapeHtml(statusLabel(item.screenStatus))}</span>
                </div>
                ${
                  saved
                    ? `<p class="log-meta">Roman 11:30: ${escapeHtml(LESSON_LABELS[log.romanLesson] || "Unset")}</p>
                       <p class="muted" style="margin-top:6px">${escapeHtml(log.worked || "No note")}</p>
                       ${log.parent ? `<p class="log-meta">Saved by ${escapeHtml(log.parent)}</p>` : ""}`
                    : `<p class="empty">Not wrapped up yet.</p>`
                }
              </article>`;
          })
          .join("")}
        <button class="primary" id="copy-weekly-report" type="button" style="width:100%;margin-top:12px">Copy Weekly Report for Boys' Day</button>
        <pre class="report-preview" id="report-preview">${escapeHtml(state.reportText || "Wrap up the days, then copy the weekly report.")}</pre>
      </section>
    </div>
  `;
}

function captureDailyDraftFromDom() {
  if (!document.getElementById("wrap-up-form")) return;
  const draft = currentDaily();
  draft.worked = document.getElementById("wrap-note")?.value ?? draft.worked;
  state.dailyDraft = draft;
}

function render() {
  syncParentToggle();
  if (!state.data) {
    view.innerHTML = `<section class="card"><p class="muted">Loading the shared day…</p></section>`;
    return;
  }

  captureDailyDraftFromDom();

  const html = {
    today: renderToday,
    bins: renderBins,
    week: renderWeek,
  }[state.tab]();

  const active = document.activeElement;
  const keepId = active && active.id ? active.id : null;
  const keepValue = keepId ? active.value : null;
  view.innerHTML = html;
  if (keepId) {
    const next = document.getElementById(keepId);
    if (next) {
      if (keepValue !== null && "value" in next) next.value = keepValue;
      next.focus();
    }
  }
}

async function changeDate(nextDate) {
  captureDailyDraftFromDom();
  state.selectedDate = nextDate;
  state.dailyDraft = null;
  state.wrapOpen = false;
  state.reportText = "";
  await loadState();
}

function onTabClick(event) {
  const button = event.target.closest("[data-tab]");
  if (!button) return;
  captureDailyDraftFromDom();
  state.tab = button.dataset.tab;
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.tab === state.tab);
  });
  render();
}

function onParentClick(event) {
  const button = event.target.closest("[data-who]");
  if (!button) return;
  state.parent = button.dataset.who;
  localStorage.setItem("boys-day-parent", state.parent);
  syncParentToggle();
}

async function copyWeeklyReport() {
  const report = await api("/api/weekly-report");
  state.reportText = report.text;
  try {
    await navigator.clipboard.writeText(report.text);
    toast("Weekly report copied");
  } catch {
    const area = document.createElement("textarea");
    area.value = report.text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    toast("Weekly report copied");
  }
  render();
}

async function onViewClick(event) {
  const target = event.target.closest("button");
  if (!target || !state.data) return;

  if (target.dataset.shiftDate) {
    await changeDate(addDays(viewingDate(), Number(target.dataset.shiftDate)));
    return;
  }

  if (target.hasAttribute("data-jump-today")) {
    await changeDate(localDate());
    return;
  }

  if (target.dataset.toggle) {
    const item = state.data.day.checklist.find((entry) => entry.id === target.dataset.toggle);
    if (!item) return;
    await mutate(`/api/checklist/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        date: viewingDate(),
        done: !item.done,
        parent: state.parent,
      }),
    });
    return;
  }

  if (target.dataset.swap) {
    await mutate("/api/day-picks/swap", {
      method: "POST",
      body: JSON.stringify({ date: viewingDate(), slot: target.dataset.swap }),
    });
    return;
  }

  if (target.id === "wrap-toggle") {
    captureDailyDraftFromDom();
    state.wrapOpen = !state.wrapOpen;
    render();
    return;
  }

  if (target.dataset.screenHeld) {
    captureDailyDraftFromDom();
    state.dailyDraft = { ...currentDaily(), screenHeld: target.dataset.screenHeld };
    render();
    return;
  }

  if (target.dataset.lesson) {
    captureDailyDraftFromDom();
    state.dailyDraft = { ...currentDaily(), romanLesson: target.dataset.lesson };
    render();
    return;
  }

  if (target.id === "save-day") {
    captureDailyDraftFromDom();
    const daily = currentDaily();
    await mutate("/api/daily-log", {
      method: "POST",
      body: JSON.stringify({
        date: viewingDate(),
        parent: state.parent,
        screenHeld: daily.screenHeld,
        romanLesson: daily.romanLesson,
        worked: daily.worked,
      }),
    });
    state.wrapOpen = false;
    render();
    toast("Day saved");
    return;
  }

  if (target.dataset.rotate) {
    await mutate(`/api/bins/${target.dataset.rotate}/rotate`, {
      method: "POST",
      body: JSON.stringify({ date: viewingDate() }),
    });
    toast("Bin updated");
    return;
  }

  if (target.dataset.meeting) {
    await mutate(`/api/bins/${target.dataset.meeting}/meeting`, {
      method: "POST",
      body: JSON.stringify({ date: viewingDate() }),
    });
    return;
  }

  if (target.id === "copy-weekly-report") {
    try {
      await copyWeeklyReport();
    } catch (error) {
      toast(error.message);
    }
  }
}

function onViewInput(event) {
  if (event.target.closest("#wrap-up-form")) {
    captureDailyDraftFromDom();
  }
}

document.querySelector(".tabbar").addEventListener("click", onTabClick);
document.querySelector(".topbar").addEventListener("click", onParentClick);
view.addEventListener("click", onViewClick);
view.addEventListener("input", onViewInput);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((error) => {
    console.error(error);
  });
}

state.selectedDate = localDate();
syncParentToggle();
await loadState();
setInterval(async () => {
  try {
    const { rev } = await api("/api/rev");
    if (rev !== state.rev) {
      if (isEditingForm()) {
        setSync("", "Live");
        return;
      }
      state.dailyDraft = null;
      await loadState({ quiet: true });
    } else {
      setSync("", "Live");
    }
  } catch {
    setSync("stale", "Reconnecting");
  }
}, 2000);

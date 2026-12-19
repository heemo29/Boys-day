const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STATUS_LABELS = {
  held: "Held",
  "screen-free": "Held",
  partial: "Partial",
  screens: "Screens Used",
};
const HELD_LABELS = {
  yes: "Yes",
  partial: "Partial",
  screens: "Screens Used",
};
const LESSON_LABELS = {
  nailed: "Nailed",
  working: "Working",
  struggled: "Struggled",
};

const state = {
  tab: "today",
  data: null,
  rev: 0,
  parent: "Hayden",
  selectedKind: "Wrestling / Physical Play",
  ideaFilter: "All",
  historyDate: null,
  editingBin: null,
  editingItem: null,
  note: "",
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

function formatLongDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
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
  syncPill.className = `sync-pill${kind ? ` is-${kind}` : ""}`;
  syncPill.textContent = label;
}

async function api(path, options = {}) {
  const date = localDate();
  const url = new URL(path, window.location.origin);
  if (!url.searchParams.has("date")) url.searchParams.set("date", date);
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

function isEditingForm() {
  const el = document.activeElement;
  if (!el) return false;
  return Boolean(
    el.closest("#daily-log-form") ||
      el.closest("#add-item-form") ||
      el.closest(".edit-box") ||
      el.id === "log-note" ||
      el.id === "new-item" ||
      el.id === "new-slot"
  );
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

function renderBanner() {
  const phase = state.data.phase;
  return `
    <aside class="banner">
      <strong>${escapeHtml(phase.label)}</strong>
      <span>${escapeHtml(phase.detail)}</span>
      <span class="banner-line">Pilot Dec 21–23 · Off Dec 24–Jan 3 · Full launch Jan 4</span>
    </aside>
  `;
}

function renderToday() {
  const { day, week } = state.data;
  const daily = currentDaily();

  return `
    <div class="stack">
      ${renderBanner()}
      <section class="card">
        <p class="muted">${escapeHtml(formatLongDate(day.date))}</p>
        <h2>Weekday screen-free status</h2>
        <p class="muted">Screen-free is the weekday default. Each day shows what actually held.</p>
        <div class="dots" style="margin-top:12px">
          ${week.days
            .map((item) => {
              const label = WEEKDAY_LABELS[item.weekday];
              return `
                <div class="dot ${statusClass(item.screenStatus)} ${item.date === day.date ? "is-today" : ""}">
                  <span>${label}</span>
                  <span class="mark"></span>
                  <span>${escapeHtml(statusLabel(item.screenStatus))}</span>
                </div>`;
            })
            .join("")}
        </div>
      </section>

      <section class="card">
        <div class="spread">
          <h2>Daily rhythm</h2>
          <span class="muted">${day.checklist.filter((item) => item.done).length}/${day.checklist.length}</span>
        </div>
        ${
          day.checklist.length
            ? day.checklist
                .map((item) => {
                  if (state.editingItem === item.id) {
                    return `
                      <div class="edit-box">
                        <input data-edit-slot="${item.id}" value="${escapeHtml(item.slot || "")}" maxlength="24" placeholder="Time" />
                        <input data-edit-title="${item.id}" value="${escapeHtml(item.title)}" maxlength="160" />
                        <div class="bin-actions">
                          <button class="primary" data-save-item="${item.id}" type="button">Save</button>
                          <button data-cancel-item type="button">Cancel</button>
                        </div>
                      </div>`;
                  }
                  return `
                    <div class="check-item ${item.done ? "is-done" : ""}">
                      <button class="check-toggle" data-toggle="${item.id}" type="button" aria-label="Toggle ${escapeHtml(item.title)}">${item.done ? "✓" : ""}</button>
                      <div>
                        ${item.slot ? `<div class="slot">${escapeHtml(item.slot)}</div>` : ""}
                        <div class="check-title">${escapeHtml(item.title)}</div>
                      </div>
                      <div class="item-tools">
                        <button class="icon-btn" data-edit-item="${item.id}" type="button" aria-label="Edit item">✎</button>
                        <button class="icon-btn" data-delete-item="${item.id}" type="button" aria-label="Delete item">×</button>
                      </div>
                    </div>`;
                })
                .join("")
            : `<p class="empty">No items yet. Add one below.</p>`
        }
        <form class="composer stacked" id="add-item-form">
          <input id="new-slot" name="slot" maxlength="24" placeholder="Time, optional" />
          <input id="new-item" name="title" maxlength="160" placeholder="Add a rhythm item" />
          <button class="primary" type="submit">Add</button>
        </form>
        <button class="ghost" id="reset-day" type="button" style="width:100%;margin-top:10px">Reset for a new day</button>
      </section>

      <section class="card" id="daily-log-form">
        <h2>Daily Log</h2>
        <p class="muted">What actually happened today. Both phones share this card.</p>
        <div class="parents" style="margin:10px 0">
          ${state.data.family.parents
            .map(
              (parent) =>
                `<button class="parent-btn ${daily.parent === parent ? "is-on" : ""}" data-daily-parent="${parent}" type="button">${parent}</button>`
            )
            .join("")}
        </div>
        <p class="field-label">Screen-free held?</p>
        <div class="chips">
          ${[
            ["yes", "Yes"],
            ["partial", "Partial"],
            ["screens", "Screens Used"],
          ]
            .map(
              ([value, label]) =>
                `<button class="chip ${daily.screenHeld === value ? "is-on" : ""}" data-screen-held="${value}" type="button">${label}</button>`
            )
            .join("")}
        </div>
        <p class="field-label">Roman's 11:30 lesson</p>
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
        <label class="field-label" for="daily-worked">What worked</label>
        <input class="note-input" id="daily-worked" maxlength="240" value="${escapeHtml(daily.worked)}" placeholder="Short win" />
        <label class="field-label" for="daily-friction">Where friction hit</label>
        <input class="note-input" id="daily-friction" maxlength="240" value="${escapeHtml(daily.friction)}" placeholder="Short friction note" />
        <label class="field-label" for="daily-rhys">Rhys note</label>
        <input class="note-input" id="daily-rhys" maxlength="240" value="${escapeHtml(daily.rhysNote)}" placeholder="How Rhys did" />
        <button class="ghost swap-toggle ${daily.binSwapNeeded ? "is-on" : ""}" id="bin-swap-toggle" type="button">
          Bin swap needed? ${daily.binSwapNeeded ? "Yes" : "No"}
        </button>
        ${
          daily.binSwapNeeded
            ? `<input class="note-input" id="daily-bin-note" maxlength="160" value="${escapeHtml(daily.binSwapNote)}" placeholder="Which bin / note" />`
            : ""
        }
        <button class="primary" id="save-daily-log" type="button" style="width:100%;margin-top:12px">Save Daily Log</button>
      </section>

      <section class="card">
        <h2>Quick activity log</h2>
        <div class="chips" id="kind-chips">
          ${state.data.catalogs.logKinds
            .map(
              (kind) =>
                `<button class="chip ${state.selectedKind === kind ? "is-on" : ""}" data-kind="${escapeHtml(kind)}" type="button">${escapeHtml(kind)}</button>`
            )
            .join("")}
        </div>
        <div class="parents" style="margin-top:10px">
          ${state.data.family.parents
            .map(
              (parent) =>
                `<button class="parent-btn ${state.parent === parent ? "is-on" : ""}" data-parent="${parent}" type="button">${parent}</button>`
            )
            .join("")}
        </div>
        <input class="note-input" id="log-note" maxlength="160" placeholder="Optional short note" value="${escapeHtml(state.note)}" style="width:100%;margin-top:10px" />
        <button class="primary" id="log-activity" type="button" style="width:100%;margin-top:10px">Log ${escapeHtml(state.selectedKind)}</button>
        <div style="margin-top:8px">
          ${
            day.logs.length
              ? day.logs
                  .map(
                    (entry) => `
                      <div class="log-entry">
                        <div class="spread">
                          <strong>${escapeHtml(entry.kind)}</strong>
                          <button class="icon-btn" data-delete-log="${entry.id}" type="button" aria-label="Delete log">×</button>
                        </div>
                        <div class="log-meta">${escapeHtml(entry.parent)} · ${escapeHtml(formatTime(entry.createdAt))}${entry.note ? ` · ${escapeHtml(entry.note)}` : ""}</div>
                      </div>`
                  )
                  .join("")
              : `<p class="empty">No activities logged yet today.</p>`
          }
        </div>
      </section>
    </div>
  `;
}

function renderBinCard(bin) {
  const editing = state.editingBin === bin.id;
  const rotateLabel = bin.section === "active" ? "Move to storage" : "Move to active";
  const canRotate = bin.kind === "enrichment";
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
      ${
        bin.kind === "high-shelf"
          ? `<div class="safety-tag">Nap-time only while Rhys sleeps</div>`
          : ""
      }
      <p class="muted" style="margin-top:6px">${escapeHtml(bin.contents || "No contents listed yet.")}</p>
      <div class="bin-meta">${
        bin.kind === "enrichment"
          ? `Last rotated ${escapeHtml(formatShortDate(bin.lastRotated))}`
          : bin.kind === "high-shelf"
            ? "High-shelf safety split · never mixed with open bins"
            : "Reserved for overlapping parent calls"
      }</div>
      ${
        editing
          ? `<div class="edit-box">
              <input data-edit-name="${bin.id}" value="${escapeHtml(bin.name)}" maxlength="80" />
              <textarea data-edit-contents="${bin.id}" rows="3" maxlength="280">${escapeHtml(bin.contents)}</textarea>
              <div class="bin-actions">
                <button class="primary" data-save-bin="${bin.id}" type="button">Save</button>
                <button data-cancel-bin type="button">Cancel</button>
              </div>
            </div>`
          : `<div class="bin-actions">
              ${
                bin.section === "meeting"
                  ? `<button class="meeting-toggle is-${bin.meetingStatus}" data-meeting="${bin.id}" type="button">${bin.meetingStatus === "in_use" ? "Mark stashed" : "Mark in use"}</button>`
                  : canRotate
                    ? `<button data-rotate="${bin.id}" type="button">${rotateLabel}</button>`
                    : ""
              }
              <button data-edit-bin="${bin.id}" type="button">Edit contents</button>
              <button data-delete-bin="${bin.id}" type="button">Delete</button>
            </div>`
      }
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
        <h2>Active Rotation</h2>
        <p class="muted">Enrichment bins currently out. 4–5 items max each.</p>
        ${enrichmentActive.length ? enrichmentActive.map(renderBinCard).join("") : `<p class="empty">No enrichment bins out.</p>`}
      </section>
      <section class="card">
        <h2>In Storage</h2>
        <p class="muted">Enrichment bins ready to rotate in.</p>
        ${enrichmentStorage.length ? enrichmentStorage.map(renderBinCard).join("") : `<p class="empty">No enrichment bins in storage.</p>`}
      </section>
      <section class="card safety-card">
        <h2>High-Shelf · Roman 11:30 Box</h2>
        <p class="muted">Small pieces and choking hazards. Nap-time only while Rhys sleeps. Never mixed with open bins.</p>
        ${highShelf.length ? highShelf.map(renderBinCard).join("") : `<p class="empty">No high-shelf box yet.</p>`}
      </section>
      <section class="card">
        <h2>Meeting-Only Bins</h2>
        <p class="muted">Strictly for the 2–3 hours a week when both work calls overlap.</p>
        ${meeting.length ? meeting.map(renderBinCard).join("") : `<p class="empty">No meeting-only bins.</p>`}
      </section>
      <section class="card">
        <h2>Add a bin</h2>
        <form class="inline-form" id="add-bin-form">
          <input name="name" maxlength="80" placeholder="Bin name" required />
          <textarea name="contents" rows="3" maxlength="280" placeholder="What's inside"></textarea>
          <select name="section">
            <option value="active">Active enrichment</option>
            <option value="storage">Storage enrichment</option>
            <option value="high-shelf">High-shelf Roman 11:30</option>
            <option value="meeting">Meeting-Only</option>
          </select>
          <button class="primary" type="submit">Add bin</button>
        </form>
      </section>
    </div>
  `;
}

function renderIdeas() {
  const categories = ["All", ...state.data.catalogs.ideaCategories];
  const ideas = state.data.ideas.filter(
    (idea) => state.ideaFilter === "All" || idea.category === state.ideaFilter
  );

  return `
    <div class="stack">
      <section class="card">
        <h2>Ideas & Curriculum</h2>
        <p class="muted">Roman (3) Future-Man work and Rhys (1) parallel play. Practical capability, grit, real tools, and safe toddler jobs.</p>
        <div class="pills" style="margin-top:12px">
          ${categories
            .map(
              (category) =>
                `<button class="pill ${state.ideaFilter === category ? "is-on" : ""}" data-filter="${escapeHtml(category)}" type="button">${escapeHtml(category)}</button>`
            )
            .join("")}
        </div>
      </section>
      <section class="card">
        ${
          ideas.length
            ? ideas
                .map(
                  (idea) => `
                    <article class="idea-card">
                      <strong>${escapeHtml(idea.title)}</strong>
                      <div class="idea-meta">${escapeHtml(idea.category)}${idea.custom ? " · Custom" : ""}</div>
                      <p class="muted" style="margin-top:6px">${escapeHtml(idea.detail)}</p>
                      <div class="idea-actions">
                        <button class="primary" data-add-idea="${idea.id}" type="button">+ Add to Today</button>
                        ${idea.custom ? `<button data-delete-idea="${idea.id}" type="button">Delete</button>` : ""}
                      </div>
                    </article>`
                )
                .join("")
            : `<p class="empty">No ideas in this filter.</p>`
        }
      </section>
      <section class="card">
        <h2>Add a custom idea</h2>
        <form class="inline-form" id="add-idea-form">
          <input name="title" maxlength="120" placeholder="Idea title" required />
          <textarea name="detail" rows="3" maxlength="240" placeholder="Short how-to"></textarea>
          <select name="category">
            ${state.data.catalogs.ideaCategories
              .map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)
              .join("")}
          </select>
          <button class="primary" type="submit">Save idea</button>
        </form>
      </section>
    </div>
  `;
}

function renderWeek() {
  const { week } = state.data;

  return `
    <div class="stack">
      ${renderBanner()}
      <section class="card">
        <h2>This week</h2>
        <p class="muted">${escapeHtml(formatShortDate(week.start))} – ${escapeHtml(formatShortDate(week.end))}</p>
        <p class="muted" style="margin-top:6px">Actual screen-free status for each weekday. No quota.</p>
        <div class="dots" style="margin-top:12px">
          ${week.days
            .map((item) => {
              const label = WEEKDAY_LABELS[item.weekday];
              return `
                <div class="dot ${statusClass(item.screenStatus)}">
                  <span>${label}</span>
                  <span class="mark"></span>
                  <span>${escapeHtml(statusLabel(item.screenStatus))}</span>
                </div>`;
            })
            .join("")}
        </div>
      </section>

      <section class="card">
        <div class="spread">
          <h2>Daily logs</h2>
        </div>
        ${week.days
          .map((item) => {
            const log = item.dailyLog || {};
            return `
              <article class="history-card">
                <div class="spread">
                  <strong>${escapeHtml(formatLongDate(item.date))}</strong>
                  <span class="muted">${escapeHtml(statusLabel(item.screenStatus))}</span>
                </div>
                <p class="log-meta">Roman 11:30: ${escapeHtml(LESSON_LABELS[log.romanLesson] || "Unset")}</p>
                <p class="muted" style="margin-top:6px"><strong>Worked:</strong> ${escapeHtml(log.worked || "—")}</p>
                <p class="muted"><strong>Friction:</strong> ${escapeHtml(log.friction || "—")}</p>
                <p class="muted"><strong>Rhys:</strong> ${escapeHtml(log.rhysNote || "—")}</p>
                <p class="muted"><strong>Bin swap:</strong> ${log.binSwapNeeded ? escapeHtml(log.binSwapNote || "Yes") : "No"}</p>
                ${log.parent ? `<p class="log-meta">Logged by ${escapeHtml(log.parent)}</p>` : `<p class="empty">No daily log yet.</p>`}
              </article>`;
          })
          .join("")}
        <button class="primary" id="copy-weekly-report" type="button" style="width:100%;margin-top:12px">Copy Weekly Report for Boys' Day</button>
        <pre class="report-preview" id="report-preview">${escapeHtml(state.reportText || "Save Friday's log, then copy the weekly report.")}</pre>
      </section>
    </div>
  `;
}

function captureDailyDraftFromDom() {
  if (!document.getElementById("daily-log-form")) return;
  const draft = currentDaily();
  draft.worked = document.getElementById("daily-worked")?.value ?? draft.worked;
  draft.friction = document.getElementById("daily-friction")?.value ?? draft.friction;
  draft.rhysNote = document.getElementById("daily-rhys")?.value ?? draft.rhysNote;
  draft.binSwapNote = document.getElementById("daily-bin-note")?.value ?? draft.binSwapNote;
  state.dailyDraft = draft;
}

function render() {
  if (!state.data) {
    view.innerHTML = `<section class="card"><p class="muted">Loading the shared day…</p></section>`;
    return;
  }

  captureDailyDraftFromDom();

  const html = {
    today: renderToday,
    bins: renderBins,
    ideas: renderIdeas,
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

  if (target.dataset.toggle) {
    const item = state.data.day.checklist.find((entry) => entry.id === target.dataset.toggle);
    if (!item) return;
    await mutate(`/api/checklist/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ date: localDate(), done: !item.done }),
    });
    return;
  }

  if (target.dataset.deleteItem) {
    await mutate(`/api/checklist/${target.dataset.deleteItem}?date=${localDate()}`, {
      method: "DELETE",
    });
    return;
  }

  if (target.dataset.editItem) {
    state.editingItem = target.dataset.editItem;
    render();
    return;
  }

  if (target.hasAttribute("data-cancel-item")) {
    state.editingItem = null;
    render();
    return;
  }

  if (target.dataset.saveItem) {
    const id = target.dataset.saveItem;
    const title = document.querySelector(`[data-edit-title="${id}"]`)?.value || "";
    const slot = document.querySelector(`[data-edit-slot="${id}"]`)?.value || "";
    state.editingItem = null;
    await mutate(`/api/checklist/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ date: localDate(), title, slot }),
    });
    return;
  }

  if (target.id === "reset-day") {
    await mutate("/api/checklist/reset", {
      method: "POST",
      body: JSON.stringify({ date: localDate() }),
    });
    toast("Rhythm reset for today");
    return;
  }

  if (target.dataset.dailyParent) {
    captureDailyDraftFromDom();
    state.dailyDraft = { ...currentDaily(), parent: target.dataset.dailyParent };
    state.parent = target.dataset.dailyParent;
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

  if (target.id === "bin-swap-toggle") {
    captureDailyDraftFromDom();
    state.dailyDraft = { ...currentDaily(), binSwapNeeded: !currentDaily().binSwapNeeded };
    render();
    return;
  }

  if (target.id === "save-daily-log") {
    captureDailyDraftFromDom();
    const daily = currentDaily();
    await mutate("/api/daily-log", {
      method: "POST",
      body: JSON.stringify({ date: localDate(), ...daily }),
    });
    toast("Daily log saved");
    return;
  }

  if (target.dataset.kind) {
    state.selectedKind = target.dataset.kind;
    render();
    return;
  }

  if (target.dataset.parent) {
    state.parent = target.dataset.parent;
    render();
    return;
  }

  if (target.id === "log-activity") {
    const note = document.getElementById("log-note")?.value || "";
    state.note = "";
    await mutate("/api/logs", {
      method: "POST",
      body: JSON.stringify({
        date: localDate(),
        kind: state.selectedKind,
        parent: state.parent,
        note,
      }),
    });
    toast("Activity logged");
    return;
  }

  if (target.dataset.deleteLog) {
    await mutate(`/api/logs/${target.dataset.deleteLog}?date=${localDate()}`, {
      method: "DELETE",
    });
    return;
  }

  if (target.dataset.rotate) {
    await mutate(`/api/bins/${target.dataset.rotate}/rotate`, {
      method: "POST",
      body: JSON.stringify({ date: localDate() }),
    });
    toast("Bin rotated");
    return;
  }

  if (target.dataset.meeting) {
    await mutate(`/api/bins/${target.dataset.meeting}/meeting`, {
      method: "POST",
      body: JSON.stringify({ date: localDate() }),
    });
    return;
  }

  if (target.dataset.editBin) {
    state.editingBin = target.dataset.editBin;
    render();
    return;
  }

  if (target.hasAttribute("data-cancel-bin")) {
    state.editingBin = null;
    render();
    return;
  }

  if (target.dataset.saveBin) {
    const id = target.dataset.saveBin;
    const name = document.querySelector(`[data-edit-name="${id}"]`)?.value || "";
    const contents = document.querySelector(`[data-edit-contents="${id}"]`)?.value || "";
    state.editingBin = null;
    await mutate(`/api/bins/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ date: localDate(), name, contents }),
    });
    return;
  }

  if (target.dataset.deleteBin) {
    await mutate(`/api/bins/${target.dataset.deleteBin}?date=${localDate()}`, {
      method: "DELETE",
    });
    return;
  }

  if (target.dataset.filter) {
    state.ideaFilter = target.dataset.filter;
    render();
    return;
  }

  if (target.dataset.addIdea) {
    await mutate(`/api/ideas/${target.dataset.addIdea}/add-to-today`, {
      method: "POST",
      body: JSON.stringify({ date: localDate() }),
    });
    toast("Added to today's checklist");
    return;
  }

  if (target.dataset.deleteIdea) {
    await mutate(`/api/ideas/${target.dataset.deleteIdea}?date=${localDate()}`, {
      method: "DELETE",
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

async function onViewSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();

  if (form.id === "add-item-form") {
    const title = form.title.value.trim();
    const slot = form.slot.value.trim();
    if (!title) return;
    form.reset();
    await mutate("/api/checklist", {
      method: "POST",
      body: JSON.stringify({ date: localDate(), title, slot }),
    });
    return;
  }

  if (form.id === "add-bin-form") {
    await mutate("/api/bins", {
      method: "POST",
      body: JSON.stringify({
        date: localDate(),
        name: form.name.value,
        contents: form.contents.value,
        section: form.section.value,
      }),
    });
    form.reset();
    return;
  }

  if (form.id === "add-idea-form") {
    await mutate("/api/ideas", {
      method: "POST",
      body: JSON.stringify({
        date: localDate(),
        title: form.title.value,
        detail: form.detail.value,
        category: form.category.value,
      }),
    });
    form.reset();
  }
}

function onViewInput(event) {
  if (event.target.id === "log-note") {
    state.note = event.target.value;
  }
  if (event.target.closest("#daily-log-form")) {
    captureDailyDraftFromDom();
  }
}

document.querySelector(".tabbar").addEventListener("click", onTabClick);
view.addEventListener("click", onViewClick);
view.addEventListener("submit", onViewSubmit);
view.addEventListener("input", onViewInput);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((error) => {
    console.error(error);
  });
}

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

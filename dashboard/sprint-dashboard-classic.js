/**
 * Classic sprint dashboard: loads data/monopoly-sprint.json.
 * Refresh pulls latest from Jira via POST /api/refresh-sprint (dashboard server only).
 */
const DATA_URL = "data/monopoly-sprint.json";
const REFRESH_API = "/api/refresh-sprint";

const chartPalette = ["#6366f1", "#00d4ff", "#10b981", "#ef4444", "#f59e0b", "#8b5cf6", "#64748b"];

let typeChartInst = null;
let statusChartInst = null;
let burnupChartInst = null;
let velocityChartInst = null;

function destroyCharts() {
  [typeChartInst, statusChartInst, burnupChartInst, velocityChartInst].forEach((c) => {
    if (c) c.destroy();
  });
  typeChartInst = statusChartInst = burnupChartInst = velocityChartInst = null;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setHtml(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

function startOfLocalDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Match server: calendar days from today to sprint end (local dates). */
function computeDaysRemainingLocal(sprint) {
  if (!sprint?.endDate) return null;
  const end = new Date(sprint.endDate);
  const now = new Date();
  const endDay = startOfLocalDay(end);
  const nowDay = startOfLocalDay(now);
  return Math.max(0, Math.round((endDay - nowDay) / 86400000));
}

/** 0–100: time elapsed through sprint window (by instant, not calendar days). */
function computeElapsedPct(sprint) {
  if (!sprint?.startDate || !sprint?.endDate) return null;
  const start = new Date(sprint.startDate).getTime();
  const end = new Date(sprint.endDate).getTime();
  const now = Date.now();
  const total = end - start;
  if (total <= 0) return null;
  const t = (now - start) / total;
  return Math.min(100, Math.max(0, Math.round(t * 1000) / 10));
}

function classifyStatus(status) {
  const s = (status || "").toLowerCase();
  if (s.includes("cancel")) return "cancelled";
  if (s === "done" || s.includes("complete") || s.includes("closed")) return "done";
  if (
    s.includes("development") ||
    s.includes("testing") ||
    s.includes("analysis") ||
    s.includes("progress") ||
    s.includes("review")
  )
    return "wip";
  if (s.includes("blocked") || s.includes("not ready")) return "blocked";
  return "todo";
}

function rollupFromByStatus(byStatus) {
  let doneC = 0;
  let wipC = 0;
  let todoC = 0;
  let blockedC = 0;
  let cancelledC = 0;
  for (const [st, n] of Object.entries(byStatus || {})) {
    const c = classifyStatus(st);
    if (c === "cancelled") cancelledC += n;
    else if (c === "done") doneC += n;
    else if (c === "wip") wipC += n;
    else if (c === "blocked") blockedC += n;
    else todoC += n;
  }
  return { doneC, wipC, todoC, blockedC, cancelledC };
}

function fmtDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function sprintHealth(data) {
  const { stats } = data;
  const days = computeDaysRemainingLocal(data.sprint);
  const risk = stats.completionPct < 60 && days != null && days <= 3;
  const warn = !risk && stats.completionPct < 70 && days != null && days <= 5;
  if (risk) return { cls: "health-risk", text: "AT RISK — action on blockers" };
  if (warn) return { cls: "health-warning", text: "Watch — tight timeline" };
  return { cls: "health-good", text: "On track" };
}

function buildAlert(data) {
  const s = data.stats;
  const days = computeDaysRemainingLocal(data.sprint);
  const parts = [];
  if (days != null) parts.push(`${days} day(s) remaining`);
  parts.push(`${s.completionPct}% completion`);
  if (s.blocked?.length) parts.push(`${s.blocked.length} blocked`);
  if (s.unassignedOpen) parts.push(`${s.unassignedOpen} unassigned`);
  const risk = s.completionPct < 60 && days != null && days <= 3;
  return {
    html: `<strong>${risk ? "Sprint at risk:" : "Sprint status:"}</strong> ${parts.join(" · ")}`,
    risk,
  };
}

function renderTimeline(sprint) {
  const start = sprint?.startDate ? new Date(sprint.startDate) : null;
  const end = sprint?.endDate ? new Date(sprint.endDate) : null;
  if (!start || !end) {
    setHtml("classicTimeline", '<div class="metric-label">No sprint dates</div>');
    return;
  }
  const span = end - start;
  const week1 = new Date(start.getTime() + span * 0.25);
  const today = startOfLocalDay(new Date());
  const points = [
    { label: "Start", day: startOfLocalDay(start) },
    { label: "Week 1", day: startOfLocalDay(week1) },
    { label: "Now", day: today },
    { label: "End", day: startOfLocalDay(end) },
  ];
  const html = points
    .map((p) => {
      let cls = "future";
      if (p.label === "Now") cls = "current";
      else if (p.day < today) cls = "completed";
      else if (p.day > today) cls = "future";
      else cls = "current";
      return `<div class="timeline-point ${cls}"><div class="t-dot"></div><div class="t-label">${escapeHtml(
        p.label
      )}</div></div>`;
    })
    .join("");
  setHtml("classicTimeline", html);
}

function renderMiniChart(elapsedPct) {
  const el = document.getElementById("classicMiniChart");
  if (!el) return;
  if (elapsedPct == null) {
    el.innerHTML = "";
    return;
  }
  const n = 12;
  const p = Math.min(100, Math.max(0, elapsedPct)) / 100;
  el.innerHTML = Array.from({ length: n }, (_, i) => {
    const lo = i / n;
    const hi = (i + 1) / n;
    let bg = "#374151";
    if (p >= hi) bg = "#10b981";
    else if (p > lo) bg = "#00d4ff";
    return `<div class="mini-bar" style="height:100%;background:${bg};"></div>`;
  }).join("");
}

function renderHealthPills(stats) {
  const pills = [];
  if (stats.blocked?.length)
    pills.push(
      `<div class="status-pill"><span class="pill-dot" style="background:#ef4444"></span>${stats.blocked.length} Blocked</div>`
    );
  if (stats.unassignedOpen > 0)
    pills.push(
      `<div class="status-pill"><span class="pill-dot" style="background:#6366f1"></span>${stats.unassignedOpen} Unassigned</div>`
    );
  if (stats.bugsOpen > 0)
    pills.push(
      `<div class="status-pill"><span class="pill-dot" style="background:#f59e0b"></span>${stats.bugsOpen} Bugs open</div>`
    );
  setHtml("classicHealthPills", pills.length ? pills.join("") : '<span class="metric-label">No extra flags</span>');
}

function renderStatusNumericList(roll) {
  const rows = [
    { icon: "✅", text: "Done", count: roll.doneC, bg: "rgba(16,185,129,0.2)", color: "#10b981" },
    { icon: "🔄", text: "In progress", count: roll.wipC, bg: "rgba(245,158,11,0.2)", color: "#f59e0b" },
    { icon: "📝", text: "To do", count: roll.todoC, bg: "rgba(99,102,241,0.2)", color: "#6366f1" },
    { icon: "🚫", text: "Blocked", count: roll.blockedC, bg: "rgba(239,68,68,0.2)", color: "#ef4444" },
    { icon: "⛔", text: "Cancelled", count: roll.cancelledC, bg: "rgba(100,116,139,0.2)", color: "#94a3b8" },
  ];
  setHtml(
    "statusNumericList",
    rows
      .map(
        (r) => `<div class="ac-status">
      <span>${r.icon}</span>
      <span class="ac-text">${escapeHtml(r.text)}</span>
      <span class="ac-count" style="background:${r.bg};color:${r.color}">${r.count}</span>
    </div>`
      )
      .join("")
  );
}

function renderIssueTypeLegend(byType) {
  const entries = Object.entries(byType || {}).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    setHtml("issueTypeLegend", "");
    return;
  }
  setHtml(
    "issueTypeLegend",
    entries
      .map(
        ([name, count]) =>
          `<div class="issue-type-row"><span class="type-name">${escapeHtml(name)}</span><span class="type-count">${count}</span></div>`
      )
      .join("")
  );
}

function renderTeamGrid(byAssignee) {
  const entries = Object.entries(byAssignee || {}).sort((a, b) => {
    if (a[0] === "Unassigned") return 1;
    if (b[0] === "Unassigned") return -1;
    return b[1].done + b[1].wip + b[1].todo - (a[1].done + a[1].wip + a[1].todo);
  });
  setHtml(
    "classicTeamGrid",
    entries
      .map(([name, s]) => {
        const un = name === "Unassigned";
        const cardClass = un ? "team-member-card unassigned-card" : "team-member-card";
        const nameHtml = un ? `<div class="tm-name" style="color:#ef4444">⚠️ ${escapeHtml(name)}</div>` : `<div class="tm-name">${escapeHtml(name)}</div>`;
        const todoColor = un ? "#f87171" : "#a5b4fc";
        return `<div class="${cardClass}">
        ${nameHtml}
        <div class="tm-stats">
          <div class="stat"><span class="tm-stat-val" style="color:#10b981">${s.done}</span><div>Done</div></div>
          <div class="stat"><span class="tm-stat-val" style="color:#f59e0b">${s.wip}</span><div>WIP</div></div>
          <div class="stat"><span class="tm-stat-val" style="color:${todoColor}">${s.todo}</span><div>To do</div></div>
        </div>
      </div>`;
      })
      .join("")
  );
}

function renderRisks(data) {
  const stats = data.stats;
  const issues = data.issues || [];
  const days = computeDaysRemainingLocal(data.sprint);
  const items = [];

  for (const b of stats.blocked || []) {
    items.push(`<div class="risk-item">
      <div>🚫</div>
      <div>
        <div class="risk-title">${escapeHtml(b.key)} blocked — ${escapeHtml(b.priority || "—")} priority</div>
        <div class="risk-desc">${escapeHtml(b.summary)} · Assignee: ${escapeHtml(b.assignee || "—")}</div>
      </div>
    </div>`);
  }

  const atRisk = stats.completionPct < 60 && days != null && days <= 3;
  if (atRisk || (days != null && days <= 2 && stats.completionPct < 85)) {
    const left = stats.active - stats.done;
    items.push(`<div class="risk-item warning">
      <div>⏰</div>
      <div>
        <div class="risk-title">Sprint timeline pressure</div>
        <div class="risk-desc">${days != null ? `${days} day(s) left` : "End date unknown"} · ${stats.completionPct}% done · ${left} items not done (excl. cancelled)</div>
      </div>
    </div>`);
  }

  if (stats.unassignedOpen > 0) {
    const hi = issues.find(
      (i) => !i.done && !i.assignee && /highest|critical|blocker/i.test(i.priority || "")
    );
    items.push(`<div class="risk-item warning">
      <div>👤</div>
      <div>
        <div class="risk-title">${stats.unassignedOpen} open item(s) unassigned</div>
        <div class="risk-desc">${hi ? `Includes ${escapeHtml(hi.key)} (${escapeHtml(hi.priority || "")})` : "Assign owners to reduce slip risk."}</div>
      </div>
    </div>`);
  }

  if (stats.bugsOpen > 0) {
    const bug = (stats.bugs || []).find((b) => !b.done);
    items.push(`<div class="risk-item warning">
      <div>🐛</div>
      <div>
        <div class="risk-title">${stats.bugsOpen} bug(s) still open</div>
        <div class="risk-desc">${bug ? `${escapeHtml(bug.key)} — ${escapeHtml(bug.status)}` : "Review bug queue before release."}</div>
      </div>
    </div>`);
  }

  const hiOpen = issues.filter((i) => {
    if (i.done || /cancel/i.test(i.status || "")) return false;
    return /highest|critical|blocker|major/i.test(i.priority || "");
  });
  const blockedKeys = new Set((stats.blocked || []).map((b) => b.key));
  for (const i of hiOpen.slice(0, 4)) {
    if (blockedKeys.has(i.key)) continue;
    items.push(`<div class="risk-item warning">
      <div>⚠️</div>
      <div>
        <div class="risk-title">${escapeHtml(i.key)} — ${escapeHtml(i.priority || "High")}</div>
        <div class="risk-desc">${escapeHtml(i.summary)} · ${escapeHtml(i.status || "")} · ${i.assignee ? escapeHtml(i.assignee) : "Unassigned"}</div>
      </div>
    </div>`);
  }

  if (!items.length) {
    setHtml("classicRisks", '<div class="metric-label">No major risks flagged in this snapshot.</div>');
    return;
  }
  setHtml("classicRisks", items.join(""));
}

function carryOverScore(i) {
  let s = 0;
  const type = (i.type || "").toLowerCase();
  const st = (i.status || "").toLowerCase();
  if (type.includes("epic")) s += 100;
  if (/blocked|not ready/.test(st)) s += 50;
  const p = (i.priority || "").toLowerCase();
  if (/highest|critical|blocker/.test(p)) s += 40;
  if (/major|high/.test(p)) s += 28;
  if (/medium/.test(p)) s += 12;
  if (!i.assignee) s += 22;
  if (/\bto do\b|^new$|backlog/.test(st) || st === "to do") s += 18;
  if (/in test|testing/.test(st)) s += 8;
  return s;
}

function carryTagForIssue(i) {
  const type = (i.type || "").trim();
  const p = (i.priority || "").trim();
  const tl = type.toLowerCase();
  const pl = p.toLowerCase();
  if (tl.includes("epic")) {
    return '<span class="tag tag-epic">Epic</span>';
  }
  if (/highest|critical|blocker/i.test(pl)) {
    return `<span class="tag tag-priority-highest">${escapeHtml(p || "Highest")}</span>`;
  }
  if (/major|high|medium/i.test(pl)) {
    return `<span class="tag tag-priority-med">${escapeHtml(p || "—")}</span>`;
  }
  if (/low|could|minor|trivial/i.test(pl)) {
    return `<span class="tag tag-priority-low">${escapeHtml(p || "—")}</span>`;
  }
  return `<span class="tag tag-type">${escapeHtml(type || "—")}</span>`;
}

function renderCarryOver(data) {
  const issues = data.issues || [];
  const open = issues.filter((i) => !i.done && classifyStatus(i.status) !== "cancelled");
  const scored = open.map((i) => ({ i, score: carryOverScore(i) }));
  scored.sort((a, b) => b.score - a.score || a.i.key.localeCompare(b.i.key));
  const top = scored.slice(0, 12).map((x) => x.i);

  const sn = data.meta?.sprintNumber;
  const n = Number(sn);
  const nextSprint = Number.isFinite(n) ? String(n + 1) : null;
  setText(
    "classicCarryOverTitle",
    nextSprint ? `📦 Likely carry-over items (Sprint ${nextSprint})` : "📦 Likely carry-over items"
  );
  setText(
    "classicCarryOverHint",
    "Heuristic ranking (not a Jira forecast): Epics, blocked, priority, unassigned, not started — refresh data after grooming."
  );

  if (!top.length) {
    setHtml(
      "classicCarryOverTbody",
      '<tr><td colspan="3" class="metric-label">No open items in this sprint snapshot.</td></tr>'
    );
    return;
  }

  setHtml(
    "classicCarryOverTbody",
    top
      .map(
        (i) => `<tr>
      <td class="carry-key">${escapeHtml(i.key)}</td>
      <td>${escapeHtml(i.summary)}</td>
      <td>${carryTagForIssue(i)}</td>
    </tr>`
      )
      .join("")
  );
}

function renderRecommendations(data) {
  const stats = data.stats;
  const issues = data.issues || [];
  const roll = rollupFromByStatus(stats.byStatus);
  const days = computeDaysRemainingLocal(data.sprint);
  const risk = stats.completionPct < 60 && days != null && days <= 3;
  const sn = data.meta?.sprintNumber || "?";
  const n = Number(sn);
  const nextLab = Number.isFinite(n) ? `Sprint ${n + 1}` : "the next sprint";

  const immediate = [];
  for (const b of (stats.blocked || []).slice(0, 3)) {
    immediate.push(`Unblock ${b.key}`);
  }
  const hiUn = issues.find(
    (i) => !i.done && !i.assignee && /highest|critical|blocker/i.test(i.priority || "")
  );
  if (hiUn) immediate.push(`Assign ${hiUn.key} (${hiUn.priority || "high priority"})`);
  const testingBugs = (stats.bugs || []).filter((b) => !b.done && /test/i.test(b.status || ""));
  if (testingBugs.length) {
    immediate.push(`Close or verify ${testingBugs.length} bug(s) in testing`);
  } else if (stats.bugsOpen > 0) {
    immediate.push(`Triage ${stats.bugsOpen} open bug(s)`);
  }
  if (!immediate.length) {
    immediate.push("No urgent scripted actions — monitor blockers and assignments daily");
  }

  const today = [];
  if (roll.wipC > 0) {
    today.push(`Focus ${roll.wipC} in-progress item(s) toward done`);
  }
  today.push(`Plan carry-over for ${nextLab}`);
  if (risk || (days != null && days <= 3)) {
    today.push("Update stakeholders on sprint risks");
  } else {
    today.push("Share progress in stand-up");
  }

  const thisSprint = [];
  const inTest = issues.filter((i) => !i.done && /test/i.test(i.status || ""));
  if (inTest.length) {
    thisSprint.push(`Complete or hand off ${inTest.length} item(s) in testing`);
  }
  if ((stats.blocked || []).length) {
    thisSprint.push("Document blocker reasons and owners in Jira");
  }
  thisSprint.push("Prep retrospective themes (wins, misses, process)");

  const process = [
    "Assign owners at sprint start",
    "Break down Epics before committing capacity",
    "Keep descriptions and acceptance criteria current",
  ];

  function recBox(mod, titleHtml, lines) {
    const body = lines.map((l) => `• ${escapeHtml(l)}`).join("<br>");
    return `<div class="rec-box rec-box--${mod}"><div class="rec-box-title">${titleHtml}</div><div class="rec-box-list">${body}</div></div>`;
  }

  setHtml(
    "classicRecommendations",
    [
      recBox("immediate", "🔴 Immediate", immediate),
      recBox("today", "🟡 Today", today),
      recBox("sprint", "🔵 This sprint", thisSprint),
      recBox("process", "🟢 Process", process),
    ].join("")
  );
}

/** Burnup: scope line, ideal completion ramp, actual completion (interpolated to today). */
function buildBurnupModel(sprint, stats) {
  const start = sprint?.startDate ? new Date(sprint.startDate) : null;
  const end = sprint?.endDate ? new Date(sprint.endDate) : null;
  if (!start || !end) return null;

  const scope = stats.active;
  const done = stats.done;
  const labels = [];
  const dayDates = [];
  let d = startOfLocalDay(start);
  const endDay = startOfLocalDay(end);
  while (d <= endDay) {
    labels.push(
      d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })
    );
    dayDates.push(new Date(d));
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  const n = labels.length;
  if (n === 0) return null;

  const scopeLine = labels.map(() => scope);
  const idealCompleted = labels.map((_, i) => {
    if (n === 1) return scope;
    return Math.round((scope * i) / (n - 1));
  });

  const today = startOfLocalDay(new Date());
  let todayIndex = -1;
  for (let i = 0; i < dayDates.length; i++) {
    if (dayDates[i] <= today) todayIndex = i;
  }

  const actualCompleted = labels.map(() => null);
  if (todayIndex < 0) {
    actualCompleted[0] = 0;
  } else {
    for (let i = 0; i <= todayIndex; i++) {
      if (todayIndex === 0) {
        actualCompleted[i] = done;
      } else {
        actualCompleted[i] = Math.round((done * i) / todayIndex);
      }
    }
    actualCompleted[todayIndex] = done;
  }

  return { labels, scopeLine, idealCompleted, actualCompleted };
}

function initCharts(data, roll) {
  destroyCharts();
  const types = data.stats?.byType || {};
  const typeLabels = Object.keys(types);
  const typeData = Object.values(types);

  const typeCtx = document.getElementById("typeChart");
  if (typeCtx && typeof Chart !== "undefined" && typeLabels.length) {
    typeChartInst = new Chart(typeCtx, {
      type: "doughnut",
      data: {
        labels: typeLabels.map((l, i) => `${l} (${typeData[i]})`),
        datasets: [
          {
            data: typeData,
            backgroundColor: typeLabels.map((_, i) => chartPalette[i % chartPalette.length]),
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const v = ctx.raw;
                const t = typeLabels[ctx.dataIndex];
                return `${t}: ${v} issues`;
              },
            },
          },
        },
      },
    });
  }

  const statusCtx = document.getElementById("statusChart");
  if (statusCtx && typeof Chart !== "undefined") {
    const pieData = [roll.doneC, roll.wipC, roll.todoC, roll.blockedC, roll.cancelledC];
    const sum = pieData.reduce((a, b) => a + b, 0);
    if (sum > 0) {
      statusChartInst = new Chart(statusCtx, {
        type: "pie",
        data: {
          labels: ["Done", "In progress", "To do", "Blocked", "Cancelled"],
          datasets: [
            {
              data: pieData,
              backgroundColor: ["#10b981", "#f59e0b", "#6366f1", "#ef4444", "#6b7280"],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "bottom",
              labels: { color: "#94a3b8", padding: 8, font: { size: 11 } },
            },
          },
        },
      });
    }
  }

  const bu = buildBurnupModel(data.sprint, data.stats);
  const buCtx = document.getElementById("burnupChart");
  if (buCtx && typeof Chart !== "undefined" && bu) {
    burnupChartInst = new Chart(buCtx, {
      type: "line",
      data: {
        labels: bu.labels,
        datasets: [
          {
            label: "Scope (active items)",
            data: bu.scopeLine,
            borderColor: "rgba(148, 163, 184, 0.55)",
            borderDash: [4, 4],
            fill: false,
            tension: 0,
            pointRadius: 0,
          },
          {
            label: "Ideal completed",
            data: bu.idealCompleted,
            borderColor: "rgba(100, 116, 139, 0.65)",
            borderDash: [6, 4],
            fill: false,
            tension: 0,
            pointRadius: 0,
          },
          {
            label: "Completed (actual)",
            data: bu.actualCompleted,
            borderColor: "#00d4ff",
            backgroundColor: "rgba(0, 212, 255, 0.12)",
            fill: true,
            tension: 0.25,
            spanGaps: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            position: "top",
            labels: { color: "#94a3b8", boxWidth: 12 },
          },
        },
        scales: {
          x: {
            ticks: { color: "#64748b", maxRotation: 45, minRotation: 0 },
            grid: { color: "rgba(255,255,255,0.05)" },
          },
          y: {
            beginAtZero: true,
            ticks: { color: "#64748b" },
            grid: { color: "rgba(255,255,255,0.05)" },
          },
        },
      },
    });
  }

  const vel = (data.velocity && data.velocity.length ? data.velocity : []).slice(-6);
  const velCtx = document.getElementById("velocityChartClassic");
  if (velCtx && typeof Chart !== "undefined" && vel.length) {
    const labels = vel.map((v) => `S${v.shortLabel || "?"}`);
    const doneVals = vel.map((v) => v.doneIssues ?? 0);
    velocityChartInst = new Chart(velCtx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Issues completed",
            data: doneVals,
            backgroundColor: "rgba(0, 212, 255, 0.65)",
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: "#64748b" },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: "#64748b", stepSize: 1 },
            grid: { color: "rgba(255,255,255,0.05)" },
          },
        },
      },
    });
  }
}

function applyData(data) {
  const { sprint, stats, velocity } = data;
  const sn = data.meta?.sprintNumber || "?";
  const roll = rollupFromByStatus(stats.byStatus);

  setText("classicSubtitle", `Project BEDROCK | Board #${data.boardId} | ${sprint.name || "Active sprint"}`);

  const alert = buildAlert(data);
  const banner = document.getElementById("alertBanner");
  setHtml("classicAlertInner", alert.html);
  if (banner) {
    if (alert.risk) {
      banner.style.background = "linear-gradient(90deg, rgba(239, 68, 68, 0.2), rgba(239, 68, 68, 0.1))";
      banner.style.borderColor = "rgba(239, 68, 68, 0.3)";
    } else {
      banner.style.background = "linear-gradient(90deg, rgba(59, 130, 246, 0.15), rgba(59, 130, 246, 0.08))";
      banner.style.borderColor = "rgba(59, 130, 246, 0.25)";
    }
  }

  setText("classicSprintTitle", sn);
  setText("classicSprintDates", `${fmtDate(sprint.startDate)} – ${fmtDate(sprint.endDate)}`);
  renderTimeline(sprint);

  setText("classicCompletionPct", `${stats.completionPct}%`);
  const fill = document.getElementById("classicProgressFill");
  if (fill) fill.style.width = `${Math.min(100, stats.completionPct)}%`;
  setText("classicCompletionSub", `${stats.done} of ${stats.active} active items completed`);

  const daysLeft = computeDaysRemainingLocal(sprint);
  const elapsedPct = computeElapsedPct(sprint);
  setText("classicDaysLeft", daysLeft != null ? String(daysLeft) : "—");
  setText("classicDaysLabel", daysLeft != null ? "Calendar days until sprint end" : "Set sprint dates in Jira");
  if (elapsedPct != null) {
    setText("classicElapsedBadge", `↓ ${elapsedPct}% time elapsed`);
  } else {
    setText("classicElapsedBadge", "—");
  }
  renderMiniChart(elapsedPct ?? 0);

  const health = sprintHealth(data);
  const ind = document.getElementById("classicHealthDot");
  if (ind) ind.className = "health-indicator " + health.cls;
  setText("classicHealthText", health.text);
  renderHealthPills(stats);

  renderStatusNumericList(roll);
  renderIssueTypeLegend(stats.byType);
  setText("classicTeamTitle", `👥 Team performance (by assignee) — ${sprint.name || "Sprint"}`);
  renderTeamGrid(stats.byAssignee);
  renderRisks(data);
  renderCarryOver(data);
  renderRecommendations(data);

  const vel = (velocity || []).slice(-6);
  if (vel.length) {
    const avg = vel.reduce((a, v) => a + (v.doneIssues || 0), 0) / vel.length;
    setText("classicVelAvg", `Average completed issues (last ${vel.length} closed sprints): ${avg.toFixed(1)}`);
  } else {
    setText("classicVelAvg", "No closed sprint velocity in this snapshot.");
  }

  const fetched = data.fetchedAt ? new Date(data.fetchedAt).toLocaleString() : "—";
  setText("classicFooterLine1", "Dashboard — BA Workflow / Jira");
  setText("classicFooterLine2", `Last updated: ${fetched} | Data source: Jira`);

  initCharts(data, roll);
}

function setFileWarning(show) {
  const el = document.getElementById("fileProtocolWarning");
  if (el) el.style.display = show ? "flex" : "none";
}

function setRefreshNote(msg) {
  const el = document.getElementById("refreshNote");
  if (el) {
    el.textContent = msg || "";
    el.style.display = msg ? "block" : "none";
  }
}

async function loadData() {
  const overlay = document.getElementById("loadingOverlayClassic");
  const errBox = document.getElementById("dataErrorClassic");
  if (overlay) overlay.style.display = "flex";
  if (errBox) errBox.style.display = "none";

  const isFile = window.location.protocol === "file:";
  setFileWarning(isFile);

  try {
    const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (overlay) overlay.style.display = "none";
    applyData(data);
  } catch (e) {
    if (overlay) overlay.style.display = "none";
    if (errBox) {
      errBox.style.display = "flex";
      setText(
        "dataErrorClassicText",
        isFile
          ? "Cannot load JSON from file:// (browser blocks fetch). Run: npm run dashboard:serve — then open http://localhost:8765/sprint-dashboard.html"
          : `Could not load data: ${e.message || e}`
      );
    }
  }
}

async function onRefresh() {
  const btn = document.getElementById("refreshBtn");
  if (window.location.protocol === "file:") {
    setRefreshNote("Use http://localhost:8765/... after npm run dashboard:serve to enable Jira refresh.");
    await loadData();
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = "Refreshing…";
  }
  setRefreshNote("");

  try {
    const res = await fetch(REFRESH_API, { method: "POST", cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.ok === false) {
      setRefreshNote(j.error || `Jira refresh failed (${res.status}). Check .env and API access.`);
    } else {
      setRefreshNote(j.message || "Updated from Jira.");
    }
  } catch (e) {
    setRefreshNote(String(e.message || e));
  }

  await loadData();

  if (btn) {
    btn.disabled = false;
    btn.textContent = "↻ Refresh";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("refreshBtn");
  if (btn) btn.addEventListener("click", () => void onRefresh());
  loadData();
});

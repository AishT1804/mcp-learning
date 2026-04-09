#!/usr/bin/env node
/**
 * Fetches active sprint + issues for Team Monopoly board from Jira.
 * Writes dashboard/data/monopoly-sprint.json for the professional dashboard.
 *
 * Requires .env: JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN
 * Optional: MONOPOLY_BOARD_ID (default 4626)
 */
import "dotenv/config";
import axios from "axios";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, "dashboard", "data");
const OUT_FILE = path.join(OUT_DIR, "monopoly-sprint.json");

const BOARD_ID = Number(process.env.MONOPOLY_BOARD_ID || 4626);
const baseUrl = (process.env.JIRA_BASE_URL || "").replace(/\/$/, "");
const email = process.env.JIRA_EMAIL || "";
const apiToken = process.env.JIRA_API_TOKEN || "";

const FIELDS = [
  "summary",
  "status",
  "assignee",
  "issuetype",
  "priority",
  "created",
  "updated",
  "resolutiondate",
  "customfield_10016",
  "customfield_10004",
].join(",");

function authHeader() {
  return `Basic ${Buffer.from(`${email}:${apiToken}`).toString("base64")}`;
}

function agileClient() {
  return axios.create({
    baseURL: `${baseUrl}/rest/agile/1.0`,
    headers: { Authorization: authHeader(), Accept: "application/json" },
  });
}

function storyPoints(fields) {
  const v =
    fields.customfield_10016 ??
    fields.customfield_10004 ??
    null;
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeIssue(raw) {
  const f = raw.fields;
  const assignee = f.assignee?.displayName || null;
  const status = f.status?.name || "Unknown";
  const cat = f.status?.statusCategory?.key || "";
  const done = cat === "done";
  const type = f.issuetype?.name || "Unknown";
  const priority = f.priority?.name || "None";
  const created = f.created;
  const updated = f.updated;
  const resolutiondate = f.resolutiondate || null;

  let cycleDays = null;
  if (resolutiondate && created) {
    const c = new Date(created).getTime();
    const r = new Date(resolutiondate).getTime();
    if (r > c) cycleDays = Math.round(((r - c) / 86400000) * 10) / 10;
  }

  return {
    key: raw.key,
    summary: f.summary,
    status,
    statusCategory: cat,
    done,
    type,
    priority,
    assignee,
    storyPoints: storyPoints(f),
    created,
    updated,
    resolutiondate,
    cycleDays,
  };
}

async function fetchAllSprintIssues(client, sprintId) {
  const issues = [];
  let startAt = 0;
  const maxResults = 100;
  let total = Infinity;

  while (startAt < total) {
    const { data } = await client.get(`/sprint/${sprintId}/issue`, {
      params: { startAt, maxResults, fields: FIELDS },
    });
    total = data.total;
    for (const issue of data.issues || []) {
      issues.push(normalizeIssue(issue));
    }
    startAt += data.issues?.length || 0;
    if (!data.issues?.length) break;
  }
  return issues;
}

function aggregate(issues) {
  const byStatus = {};
  const byType = {};
  const byAssignee = {};
  let done = 0;
  let cancelled = 0;
  const bugs = [];

  const isCancelled = (s) => /cancel/i.test(s);

  for (const i of issues) {
    byStatus[i.status] = (byStatus[i.status] || 0) + 1;
    byType[i.type] = (byType[i.type] || 0) + 1;

    const name = i.assignee || "Unassigned";
    if (!byAssignee[name]) {
      byAssignee[name] = { done: 0, wip: 0, todo: 0 };
    }
    if (i.done) {
      done++;
      byAssignee[name].done++;
    } else if (isCancelled(i.status)) {
      cancelled++;
    } else {
      const wipStatuses = new Set([
        "in development",
        "in testing",
        "in analysis",
        "in progress",
        "in review",
        "code review",
      ]);
      const s = i.status.toLowerCase();
      if (
        wipStatuses.has(s) ||
        s.includes("development") ||
        s.includes("testing") ||
        s.includes("analysis") ||
        (s.includes("progress") && !s.includes("to do"))
      ) {
        byAssignee[name].wip++;
      } else {
        byAssignee[name].todo++;
      }
    }

    if (/bug/i.test(i.type)) {
      bugs.push({
        key: i.key,
        summary: i.summary,
        status: i.status,
        assignee: i.assignee,
        done: i.done,
      });
    }
  }

  const active = issues.length - cancelled;
  const completionPct = active > 0 ? Math.round((done / active) * 1000) / 10 : 0;

  let pointsTotal = 0;
  let pointsDone = 0;
  for (const i of issues) {
    if (i.storyPoints != null) {
      pointsTotal += i.storyPoints;
      if (i.done) pointsDone += i.storyPoints;
    }
  }

  const cycleSamples = issues.filter((i) => i.done && i.cycleDays != null).map((i) => i.cycleDays);
  const avgCycle =
    cycleSamples.length > 0
      ? Math.round((cycleSamples.reduce((a, b) => a + b, 0) / cycleSamples.length) * 10) / 10
      : null;

  const blockedIssues = issues.filter(
    (i) => !i.done && !isCancelled(i.status) && /blocked|not ready/i.test(i.status)
  );

  const unassignedOpen = issues.filter(
    (i) => !i.done && !isCancelled(i.status) && !i.assignee
  ).length;

  const bugCount = issues.filter((i) => /bug/i.test(i.type)).length;
  const bugsFixed = bugs.filter((b) => b.done).length;
  const bugsOpen = bugs.filter((b) => !b.done).length;
  const bugRate = issues.length > 0 ? Math.round((bugCount / issues.length) * 1000) / 10 : 0;

  return {
    byStatus,
    byType,
    byAssignee,
    done,
    cancelled,
    active,
    total: issues.length,
    completionPct,
    pointsTotal,
    pointsDone,
    avgCycle,
    blockedIssues,
    unassignedOpen,
    bugs,
    bugCount,
    bugsFixed,
    bugsOpen,
    bugRate,
  };
}

/** Calendar days from today (local) to sprint end date (local) — avoids UTC off-by-one. */
function sprintDaysRemaining(endDateStr) {
  if (!endDateStr) return null;
  const end = new Date(endDateStr);
  const now = new Date();
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((endDay - nowDay) / 86400000);
  return Math.max(0, diff);
}

function sprintLabel(name) {
  const m = name?.match(/(\d+)/);
  return m ? m[1] : name || "?";
}

async function fetchVelocitySnapshots(client, limit = 6) {
  const { data } = await client.get(`/board/${BOARD_ID}/sprint`, {
    params: { state: "closed", maxResults: 50 },
  });
  const closed = (data.values || []).slice(-limit);
  const snapshots = [];

  for (const sp of closed) {
    try {
      const issues = await fetchAllSprintIssues(client, sp.id);
      const done = issues.filter((i) => i.done).length;
      let pts = 0;
      let ptsDone = 0;
      for (const i of issues) {
        if (i.storyPoints != null) {
          pts += i.storyPoints;
          if (i.done) ptsDone += i.storyPoints;
        }
      }
      snapshots.push({
        id: sp.id,
        name: sp.name,
        shortLabel: sprintLabel(sp.name),
        totalIssues: issues.length,
        doneIssues: done,
        storyPointsCommitted: pts || null,
        storyPointsDone: ptsDone || null,
      });
    } catch {
      // skip sprint if error
    }
  }
  return snapshots;
}

async function main() {
  if (!baseUrl || !email || !apiToken) {
    console.error("Missing JIRA_BASE_URL, JIRA_EMAIL, or JIRA_API_TOKEN in .env");
    process.exit(1);
  }

  const client = agileClient();

  const activeRes = await client.get(`/board/${BOARD_ID}/sprint`, {
    params: { state: "active", maxResults: 10 },
  });
  const activeSprints = activeRes.data.values || [];
  if (!activeSprints.length) {
    console.error("No active sprint on board", BOARD_ID);
    process.exit(1);
  }

  const sprint = activeSprints[0];
  const issues = await fetchAllSprintIssues(client, sprint.id);
  const stats = aggregate(issues);

  let velocity = [];
  try {
    velocity = await fetchVelocitySnapshots(client, 6);
  } catch (e) {
    console.warn("Velocity fetch skipped:", e.message);
  }

  const { blockedIssues, ...statsRest } = stats;
  const payload = {
    fetchedAt: new Date().toISOString(),
    boardId: BOARD_ID,
    teamName: "Monopoly",
    sprint: {
      id: sprint.id,
      name: sprint.name,
      state: sprint.state,
      startDate: sprint.startDate || null,
      endDate: sprint.endDate || null,
      goal: sprint.goal || "",
    },
    issues,
    stats: {
      ...statsRest,
      blocked: blockedIssues.map((i) => ({
        key: i.key,
        summary: i.summary,
        status: i.status,
        priority: i.priority,
        assignee: i.assignee,
      })),
    },
    velocity,
    meta: {
      daysRemaining: sprintDaysRemaining(sprint.endDate),
      sprintNumber: sprintLabel(sprint.name),
    },
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), "utf8");
  console.log("Wrote", OUT_FILE);
  console.log(
    `Sprint: ${sprint.name} | Issues: ${issues.length} | Done: ${stats.done} | Completion: ${stats.completionPct}%`
  );
}

main().catch((err) => {
  console.error(err.response?.data || err.message || err);
  process.exit(1);
});

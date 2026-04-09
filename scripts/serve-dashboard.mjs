#!/usr/bin/env node
/**
 * Serves the dashboard folder over HTTP (no npx required).
 * POST or GET /api/refresh-sprint — runs fetch-monopoly-sprint.mjs (needs .env Jira creds).
 * Usage: node scripts/serve-dashboard.mjs
 */
import http from "http";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.join(__dirname, "..");
const ROOT = path.join(PROJECT_ROOT, "dashboard");
const FETCH_SCRIPT = path.join(PROJECT_ROOT, "scripts", "fetch-monopoly-sprint.mjs");
const PORT = Number(process.env.DASHBOARD_PORT || 8765);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function sendJson(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(obj));
}

function runFetchScript() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FETCH_SCRIPT], {
      cwd: PROJECT_ROOT,
      env: process.env,
      windowsHide: true,
    });
    let stderr = "";
    let stdout = "";
    child.stdout?.on("data", (d) => {
      stdout += d;
    });
    child.stderr?.on("data", (d) => {
      stderr += d;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error((stderr || stdout || "").trim() || `fetch script exited with code ${code}`));
    });
  });
}

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(new URL(req.url, `http://127.0.0.1`).pathname);

  if (urlPath === "/api/refresh-sprint" && (req.method === "POST" || req.method === "GET")) {
    runFetchScript()
      .then(() =>
        sendJson(res, 200, {
          ok: true,
          message: "Sprint data refreshed from Jira.",
        })
      )
      .catch((e) => sendJson(res, 500, { ok: false, error: String(e.message || e) }));
    return;
  }

  if (urlPath === "/" || urlPath === "") urlPath = "/sprint-dashboard-professional.html";

  const safe = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const filePath = path.join(ROOT, safe);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === "ENOENT") {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found: " + urlPath);
      } else {
        res.writeHead(500);
        res.end(String(err));
      }
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("");
  console.log("  Dashboard server running:");
  console.log("");
  console.log(`    http://localhost:${PORT}/sprint-dashboard-professional.html`);
  console.log(`    http://localhost:${PORT}/sprint-dashboard.html`);
  console.log("");
  console.log("  Press Ctrl+C to stop.");
  console.log("");
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Try:`);
    console.error(`  set DASHBOARD_PORT=8766 && node scripts/serve-dashboard.mjs`);
  } else {
    console.error(e);
  }
  process.exit(1);
});

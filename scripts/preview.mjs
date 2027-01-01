#!/usr/bin/env node
/**
 * Single-port preview for the chat Browser panel.
 *
 * The normal two-origin demo uses `npm run serve` (ports 8080 and 8081).
 * The chat preview panel exposes only port 3002, so this server serves:
 *   /            Site A (student), with a preview-only config.js
 *   /peer/       Site B (sample peer)
 *
 * In this preview only, Site A and Site B share the preview host, so the
 * ask is not a cross-origin test. Use `npm run serve` for the real split.
 */
import http from "node:http";
import https from "node:https";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_B = path.join(ROOT, "site-b");
const HOST = process.env.PREVIEW_HOST || "0.0.0.0";
const PORT = Number(process.env.PREVIEW_PORT || 3002);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};
const PREVIEW_CONFIG = `// Preview-only config. Site B is mounted under /peer/ on this port.
window.OPENCALL_CONFIG = Object.freeze({
  peerUrl: window.location.origin + "/peer/",
  peerNetwork: "peer_agent",
});
`;

function headersFor(type) {
  return {
    "Content-Type": type,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

function send(req, res, status, type, body) {
  const headers = headersFor(type);
  if (req.method === "HEAD") {
    res.writeHead(status, headers);
    res.end();
    return;
  }
  res.writeHead(status, headers);
  res.end(body);
}

function serveFile(req, res, root, pathname) {
  const filePath = path.resolve(root, `.${pathname}`);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    send(req, res, 403, "text/plain; charset=utf-8", "Forbidden.\n");
    return;
  }
  if (!existsSync(filePath)) {
    send(req, res, 404, "text/plain; charset=utf-8", `Not found: ${pathname}\n`);
    return;
  }
  let target = filePath;
  let stat = statSync(target);
  if (stat.isDirectory()) {
    target = path.join(target, "index.html");
    if (!existsSync(target)) {
      send(req, res, 404, "text/plain; charset=utf-8", "No index.html here.\n");
      return;
    }
    stat = statSync(target);
  }
  const type = MIME[path.extname(target).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, { ...headersFor(type), "Content-Length": stat.size });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  createReadStream(target).pipe(res);
}

function handle(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, headersFor("text/plain; charset=utf-8"));
    res.end();
    return;
  }
  if (!["GET", "HEAD"].includes(req.method)) {
    send(req, res, 405, "text/plain; charset=utf-8", "Method not allowed.\n");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://preview.local").pathname);
  } catch {
    send(req, res, 400, "text/plain; charset=utf-8", "Bad path.\n");
    return;
  }
  if (pathname === "/__health") {
    send(req, res, 200, "application/json; charset=utf-8", JSON.stringify({ ok: true, mode: "single-port-preview", port: PORT }));
    return;
  }
  if (pathname === "/config.js") {
    send(req, res, 200, "text/javascript; charset=utf-8", PREVIEW_CONFIG);
    return;
  }
  if (pathname === "/peer" || pathname === "/directory") {
    const target = pathname === "/peer" ? "/peer/" : "/directory/";
    res.writeHead(301, { ...headersFor("text/plain; charset=utf-8"), Location: target });
    res.end();
    return;
  }
  if (pathname.startsWith("/peer/")) {
    serveFile(req, res, SITE_B, pathname.slice("/peer".length));
    return;
  }
  if (pathname.startsWith("/directory/")) {
    serveFile(req, res, SITE_B, pathname.slice("/directory".length));
    return;
  }
  serveFile(req, res, ROOT, pathname);
}

const tlsCert = process.env.PREVIEW_TLS_CERT;
const tlsKey = process.env.PREVIEW_TLS_KEY;
const server = tlsCert && tlsKey
  ? https.createServer({ cert: readFileSync(tlsCert), key: readFileSync(tlsKey) }, handle)
  : http.createServer(handle);

server.listen(PORT, HOST, () => {
  const scheme = tlsCert && tlsKey ? "https" : "http";
  console.log(`OpenCall Relay preview on ${scheme}://${HOST}:${PORT}/ (Site B at /peer/)`);
});

#!/usr/bin/env node
/**
 * Local two-origin server for OpenCall Relay (Team Pact).
 *
 *   node scripts/serve.mjs
 *
 * Site A (the student site) is the project root on http://127.0.0.1:8080/.
 * Site B (the sample peer page) is ./site-b on http://localhost:8081/.
 * The two host names make these real, separate origins in a browser.
 *
 * Static files only. Every response gets CORS headers, like GitHub Pages.
 */
import http from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
};

function parseArgs(argv) {
  const options = { aPort: 8080, bPort: 8081, bind: "127.0.0.1", log: false, aHost: "127.0.0.1", bHost: "localhost" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--a-port") options.aPort = Number(argv[++i]);
    else if (arg === "--b-port") options.bPort = Number(argv[++i]);
    else if (arg === "--bind") options.bind = argv[++i];
    else if (arg === "--log") options.log = true;
    else if (arg === "--a-host") options.aHost = argv[++i];
    else if (arg === "--b-host") options.bHost = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/serve.mjs [--a-port 8080] [--b-port 8081] [--bind 127.0.0.1] [--log]");
      process.exit(0);
    } else {
      console.error(`Unknown option: ${arg}`);
      process.exit(2);
    }
  }
  return options;
}

function commonHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cache-Control": "no-store",
  };
}

function makeHandler({ name, root, log }) {
  return async (req, res) => {
    const started = Date.now();
    const headers = commonHeaders();
    const finish = (status) => {
      if (log) {
        console.log(`[${name}] ${req.method} ${req.url} -> ${status} (${Date.now() - started} ms)`);
      }
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, headers);
      res.end();
      finish(204);
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { ...headers, "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD, OPTIONS" });
      res.end("Method not allowed. This is a static site.\n");
      finish(405);
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://local.test").pathname);
    } catch {
      res.writeHead(400, { ...headers, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Bad path.\n");
      finish(400);
      return;
    }
    if (pathname === "/__health") {
      const body = JSON.stringify({ ok: true, site: name, root: path.relative(ROOT, root) || "." });
      res.writeHead(200, { ...headers, "Content-Type": "application/json; charset=utf-8" });
      res.end(req.method === "HEAD" ? undefined : body);
      finish(200);
      return;
    }
    let filePath = path.resolve(root, `.${pathname}`);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      res.writeHead(403, { ...headers, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden.\n");
      finish(403);
      return;
    }
    if (!existsSync(filePath)) {
      res.writeHead(404, { ...headers, "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Not found on ${name}: ${pathname}\n`);
      finish(404);
      return;
    }
    let stat = statSync(filePath);
    const url = new URL(req.url, "http://local.test");
    if (stat.isDirectory()) {
      if (!url.pathname.endsWith("/")) {
        res.writeHead(301, { ...headers, Location: `${url.pathname}/${url.search}` });
        res.end();
        finish(301);
        return;
      }
      const index = path.join(filePath, "index.html");
      if (!existsSync(index)) {
        res.writeHead(404, { ...headers, "Content-Type": "text/plain; charset=utf-8" });
        res.end("No index.html in this folder.\n");
        finish(404);
        return;
      }
      filePath = index;
      stat = statSync(filePath);
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    headers["Content-Type"] = type;
    headers["Content-Length"] = stat.size;
    if (path.basename(filePath) === "sandbox-worker.js") {
      headers["Content-Security-Policy"] = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
    }
    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
      finish(200);
      return;
    }
    const stream = createReadStream(filePath);
    stream.on("error", () => {
      res.destroy();
      finish(500);
    });
    stream.on("end", () => finish(200));
    stream.pipe(res);
  };
}

async function listen(server, host, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      if (error.code === "EADDRINUSE") {
        reject(new Error(`Port ${port} on ${host} is already in use. Stop the other server or pass different ports.`));
      } else {
        reject(error);
      }
    };
    server.once("error", onError);
    server.listen(port, host, () => {
      server.off("error", onError);
      resolve();
    });
  });
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const siteA = makeHandler({ name: "A", root: ROOT, log: options.log });
  const siteB = makeHandler({ name: "B", root: path.join(ROOT, "site-b"), log: options.log });
  const serverA = http.createServer(siteA);
  const serverB = http.createServer(siteB);
  await listen(serverA, options.bind, options.aPort);
  await listen(serverB, options.bind, options.bPort);
  console.log("OpenCall Relay local sites are ready:");
  console.log(`  Site A (student):   http://${options.aHost}:${options.aPort}/`);
  console.log(`  Site B (sample peer): http://${options.bHost}:${options.bPort}/`);
  console.log(`  Site A network URL: http://${options.aHost}:${options.aPort}/student_agent`);
  console.log(`  Site B network URL: http://${options.bHost}:${options.bPort}/peer_agent`);
  console.log("Press Ctrl+C to stop both.");
  const close = () => {
    serverA.close();
    serverB.close();
  };
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

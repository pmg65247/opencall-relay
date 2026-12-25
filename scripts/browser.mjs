// Shared Playwright launcher for local checks and screenshots.
// Set CHROME_PATH to use a specific Chrome or Chromium. Otherwise Playwright's
// installed build is used. In a bare container, the helper can also use a
// Playwright headless shell found in the default cache.
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

function findCachedHeadlessShell() {
  const cache = path.join(os.homedir(), ".cache", "ms-playwright");
  if (!existsSync(cache)) {
    return null;
  }
  const dirs = readdirSync(cache).filter((name) => name.startsWith("chromium_headless_shell-")).sort().reverse();
  for (const dir of dirs) {
    const candidate = path.join(cache, dir, "chrome-headless-shell-linux64", "chrome-headless-shell");
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export async function launchBrowser() {
  const executablePath = process.env.CHROME_PATH || findCachedHeadlessShell() || undefined;
  return chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
  });
}

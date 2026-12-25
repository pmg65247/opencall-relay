#!/usr/bin/env node
/**
 * Capture the screenshots used in README.md and SUBMISSION.md.
 * Start the local sites first: npm run serve
 * Then run: npm run screenshots
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "screenshots");
const A = process.env.OPENCALL_A_URL || "http://127.0.0.1:8080/";
const B = process.env.OPENCALL_B_URL || "http://localhost:8081/";

async function healthy(base) {
  try {
    const response = await fetch(new URL("__health", base), { signal: AbortSignal.timeout(2500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function scrollTo(page, selector, offset = 84) {
  await page.evaluate(({ selector, offset }) => {
    const node = document.querySelector(selector);
    if (node) {
      window.scrollTo({ top: Math.max(0, node.getBoundingClientRect().top + window.scrollY - offset), behavior: "instant" });
    }
  }, { selector, offset });
  await page.waitForTimeout(350);
}

async function startLookup(page, { plan }) {
  if (plan) {
    await page.fill("#plan-date", plan);
  }
  await page.click("#start-lookup");
  await page.waitForSelector("#consent-area .relay-widget-approve", { timeout: 10000 });
}

async function approveConsent(page) {
  await page.click("#consent-area .relay-widget-approve");
  await page.waitForSelector("#results-area:not([hidden]), #consent-area .error-card", { timeout: 20000 });
  await page.waitForTimeout(700);
}

async function main() {
  if (!(await healthy(A)) || !(await healthy(B))) {
    console.error("The local sites are not running. Start them with: npm run serve");
    process.exit(1);
  }
  await mkdir(OUT, { recursive: true });
  const browser = await launchBrowser();
  const errors = [];
  const checks = [];

  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`A pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`A console: ${message.text()}`);
    }
  });

  // Keep the sticky header out of element screenshots. It stays functional in the real page.
  const unsticky = async (target) => target.addStyleTag({ content: ".site-header{position:static !important}" });

  // 1. Student site at the top.
  await page.goto(`${A}?plan=2026-12-25`, { waitUntil: "networkidle" });
  await page.waitForSelector("#results-area", { state: "attached" });
  await unsticky(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, "01-student-home.png") });
  checks.push({ check: "Student site loads", ok: (await page.title()).includes("OpenCall Relay") });

  // 2. Consent card before any contact.
  await startLookup(page, { plan: "2026-12-25" });
  await page.waitForTimeout(250);
  await scrollTo(page, ".console-grid", 84);
  await page.screenshot({ path: path.join(OUT, "02-consent-card.png") });
  checks.push({ check: "Consent card appears before contact", ok: await page.locator("#relay-consent-title").isVisible() });
  checks.push({ check: "No request made before consent", ok: (await page.locator("#live-log .log-entry").count()) === 0 });

  // 3. Approved lookup and matches.
  await approveConsent(page);
  checks.push({ check: "Directory lookup returned matches", ok: (await page.locator(".match-card").count()) > 0 });
  checks.push({ check: "Raw directory manifest is shown", ok: (await page.textContent("#raw-directory-manifest .relay-widget-manifest-meta")).includes("HTTP 200") });
  checks.push({ check: "Raw student manifest is shown", ok: (await page.textContent("#raw-student-manifest .relay-widget-manifest-meta")).includes("HTTP 200") });
  const logText = await page.locator("#live-log").innerText();
  checks.push({ check: "Log shows A to B hello/search", ok: logText.includes("A → B") && logText.includes("hello") && logText.includes("search") });
  checks.push({ check: "Log shows B to A ready/matches", ok: logText.includes("B → A") && logText.includes("ready") && logText.includes("matches") });
  await scrollTo(page, "#results-area", 16);
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, "03-matches.png") });

  // 4. Second consent, before the pitch pack is built.
  await page.click("#review-shortlist");
  await page.waitForSelector("#relay-pack-consent-title", { timeout: 10000 });
  await page.waitForTimeout(400);
  await page.locator("#pack-consent .relay-widget-card").screenshot({ path: path.join(OUT, "04-pitch-consent.png") });
  checks.push({ check: "Second consent card appears for the pack", ok: await page.locator("#relay-pack-consent-title").isVisible() });
  await page.click("#pack-consent .relay-widget-approve");
  await page.waitForSelector("#pack-output:not([hidden])", { timeout: 10000 });
  await page.waitForTimeout(450);
  await page.locator("#pack-output").screenshot({ path: path.join(OUT, "05-pitch-pack.png") });
  checks.push({ check: "Pitch pack built after approval", ok: (await page.textContent("#pack-pre")).includes("## What happens next") });
  checks.push({ check: "Pitch pack says nothing was sent", ok: (await page.textContent("#pack-note")).includes("Nothing was sent or posted") });

  // 5. Raw manifests and log after the full exchange.
  await scrollTo(page, ".console-lower", 84);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, "06-manifests-and-log.png") });
  const fullLog = await page.locator("#live-log").innerText();
  checks.push({ check: "Log shows negotiate and plan", ok: fullLog.includes("negotiate") && fullLog.includes("plan") });
  checks.push({ check: "Log shows calls data fetched from Site B", ok: fullLog.includes("data/calls.json · HTTP 200") });

  // 6. Official assistant section.
  await scrollTo(page, "#assistant-section", 16);
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(OUT, "07-assistant-chat.png") });
  checks.push({ check: "Optional spec-shaped chat is mounted", ok: (await page.locator("#ns-input").count()) === 1 && (await page.locator("#ns-key").count()) === 1 });

  // 7. Tight-deadline conflict view (Jan 5, 2027).
  const tight = await context.newPage();
  tight.on("pageerror", (error) => errors.push(`Tight pageerror: ${error.message}`));
  await tight.goto(`${A}?plan=2027-01-05`, { waitUntil: "networkidle" });
  await unsticky(tight);
  await tight.waitForTimeout(500);
  await startLookup(tight, { plan: "2027-01-05" });
  await approveConsent(tight);
  await tight.locator(".match-card").nth(1).evaluate((node) => {
    window.scrollTo({ top: Math.max(0, node.getBoundingClientRect().top + window.scrollY - 16), behavior: "instant" });
  });
  await tight.waitForTimeout(400);
  await tight.screenshot({ path: path.join(OUT, "08-tight-deadline-conflicts.png") });
  const tightText = await tight.locator("#results-area").textContent();
  checks.push({ check: "Tight date shows too-close or time conflicts", ok: tightText.includes("Too close") || tightText.includes("focus hours fit") });
  await tight.close();

  // 8. Error handling: directory offline.
  const fail = await context.newPage();
  const failErrors = [];
  fail.on("pageerror", (error) => failErrors.push(error.message));
  await fail.goto(`${A}?plan=2026-12-25`, { waitUntil: "networkidle" });
  await unsticky(fail);
  await fail.waitForTimeout(400);
  await fail.fill("#directory-url", "http://localhost:59999/");
  await startLookup(fail, { plan: "2026-12-25" });
  await fail.click("#consent-area .relay-widget-approve");
  await fail.waitForSelector("#consent-area .error-card", { timeout: 15000 });
  await fail.waitForTimeout(400);
  const errorCard = fail.locator("#consent-area .error-card");
  await errorCard.scrollIntoViewIfNeeded();
  await fail.waitForTimeout(250);
  await fail.screenshot({ path: path.join(OUT, "09-error-handling.png") });
  checks.push({ check: "Offline directory shows a clear error, not a fake match", ok: (await fail.textContent("#status-text")).includes("lookup failed") && (await fail.locator(".match-card").count()) === 0 });
  checks.push({ check: "Error page has no uncaught script error", ok: failErrors.length === 0 });
  await fail.close();

  // 9. Directory site.
  const directory = await context.newPage();
  directory.on("pageerror", (error) => errors.push(`B pageerror: ${error.message}`));
  directory.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`B console: ${message.text()}`);
    }
  });
  await directory.goto(B, { waitUntil: "networkidle" });
  await directory.waitForSelector(".call-card", { timeout: 10000 });
  await unsticky(directory);
  await directory.waitForTimeout(450);
  await directory.screenshot({ path: path.join(OUT, "10-directory-home.png") });
  checks.push({ check: "Directory shows ten calls", ok: (await directory.locator(".call-card").count()) === 10 });
  await scrollTo(directory, "#calls", 84);
  await directory.waitForTimeout(400);
  await directory.screenshot({ path: path.join(OUT, "11-directory-calls.png") });
  await scrollTo(directory, "#for-agents", 84);
  await directory.waitForTimeout(400);
  await directory.screenshot({ path: path.join(OUT, "12-directory-agent-endpoint.png") });
  await directory.fill("#call-search", "voice");
  await directory.waitForTimeout(250);
  checks.push({ check: "Directory search filters listings", ok: (await directory.locator(".call-card").count()) === 2 });
  await directory.fill("#call-search", "");
  await scrollTo(directory, "#assistant-section", 16);
  await directory.waitForTimeout(650);
  await directory.screenshot({ path: path.join(OUT, "13-directory-assistant.png") });
  await directory.close();
  await context.close();

  // 10. Mobile checks and screenshots.
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const phone = await mobile.newPage();
  await phone.goto(`${A}?plan=2026-12-25`, { waitUntil: "networkidle" });
  await unsticky(phone);
  await phone.waitForTimeout(500);
  await phone.screenshot({ path: path.join(OUT, "14-mobile-student.png") });
  const overflowA = await phone.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  checks.push({ check: "Student site has no horizontal overflow at 390 px", ok: !overflowA });
  await startLookup(phone, { plan: "2026-12-25" });
  await scrollTo(phone, "#consent-area", 72);
  await phone.waitForTimeout(300);
  await phone.screenshot({ path: path.join(OUT, "15-mobile-consent.png") });
  await phone.close();
  const phoneB = await mobile.newPage();
  await phoneB.goto(B, { waitUntil: "networkidle" });
  await phoneB.waitForSelector(".call-card");
  await unsticky(phoneB);
  await phoneB.waitForTimeout(400);
  await phoneB.screenshot({ path: path.join(OUT, "16-mobile-directory.png") });
  const overflowB = await phoneB.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const clippedB = await phoneB.evaluate(() => {
    const targets = [...document.querySelectorAll(".header-row > *, .hero h1, .hero .lead, .hero-actions .button, .peek-stats > *, .agent-peek")];
    return targets.filter((node) => node.getBoundingClientRect().right > window.innerWidth + 1).map((node) => node.className || node.tagName);
  });
  checks.push({ check: "Directory has no horizontal overflow at 390 px", ok: !overflowB });
  checks.push({ check: "Directory hero, header and buttons fit at 390 px", ok: clippedB.length === 0 });
  await phoneB.close();
  await mobile.close();

  await browser.close();
  const failed = checks.filter((item) => !item.ok);
  const report = {
    captured_at: new Date().toISOString(),
    sites: { a: A, b: B },
    checks,
    console_errors: errors,
    result: failed.length === 0 && errors.length === 0 ? "PASS" : "FAIL",
  };
  await writeFile(path.join(OUT, "walkthrough.json"), `${JSON.stringify(report, null, 2)}\n`);
  for (const item of checks) {
    console.log(`${item.ok ? "PASS" : "FAIL"}  ${item.check}`);
  }
  if (errors.length) {
    console.log("\nConsole errors:");
    for (const error of errors) {
      console.log(`  ${error}`);
    }
  }
  console.log(`\nScreenshots: ${OUT}`);
  console.log(`Result: ${report.result} (${checks.filter((item) => item.ok).length}/${checks.length} checks, ${errors.length} console errors)`);
  process.exit(report.result === "PASS" ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

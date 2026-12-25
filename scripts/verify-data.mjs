#!/usr/bin/env node
/**
 * Validate the public call listings before tests or deployment.
 * Exits non-zero when a date, required field, or machine-readable fact is missing.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planningEnd } from "../site-b/relay/directory-agent.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_DEADLINES = {
  "cognizant-open-agentic-web": "2027-01-11T08:00:00-08:00",
  "aws-amplify-your-ideas": "2027-01-15T23:59:00-08:00",
  "twilio-voice-ai": "2027-01-25T17:00:00-08:00",
  "cloud9-jetbrains": "2027-01-12T11:00:00-08:00",
  "pico-space-program": "2027-02-01T12:00:00-08:00",
  "hack-nation-global-ai": "2027-02-28T09:00:00-05:00",
  "future-agi-hacks": "2027-01-07T23:59:00+05:30",
  "callin-voice-ai": "2027-01-10T18:00:00+01:00",
  "syntaxhacks-2026": "2027-01-17T17:00:00-05:00",
  "mindcase-break-the-feed": "2027-01-17T23:59:00-08:00",
};

const errors = [];
const data = JSON.parse(readFileSync(path.join(ROOT, "site-b/data/calls.json"), "utf8"));
const fail = (message) => errors.push(message);

if (data.schema !== "opencall-directory/1") fail(`Unexpected schema: ${data.schema}`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(data.checked_on || "")) fail("checked_on must be YYYY-MM-DD");
if (!Array.isArray(data.calls) || data.calls.length !== 10) fail(`Expected 10 calls, found ${data.calls?.length}`);
if (!/estimate/i.test(data.effort_note || "")) fail("effort_note must state that effort hours are an estimate");

const ids = data.calls.map((call) => call.id);
if (new Set(ids).size !== ids.length) fail("Call ids are not unique");
for (const id of Object.keys(EXPECTED_DEADLINES)) {
  if (!ids.includes(id)) fail(`Missing call: ${id}`);
}

const checkedEnd = planningEnd(data.checked_on);
const topicLabels = data.theme_labels || {};
const rows = [];
for (const call of data.calls) {
  const where = call.id || "(missing id)";
  const strings = [
    "name", "organizer", "summary", "url", "rules_url", "deadline", "deadline_label",
    "prize", "prize_detail", "format", "format_note", "travel_support", "travel_note",
    "tools_note", "effort", "verified_on", "confidence", "notes",
  ];
  for (const field of strings) {
    if (typeof call[field] !== "string" || !call[field].trim()) fail(`${where}.${field} must be a non-empty string`);
  }
  if (EXPECTED_DEADLINES[where] !== call.deadline) fail(`${where}.deadline is ${call.deadline}; expected ${EXPECTED_DEADLINES[where]}`);
  const deadlineMs = Date.parse(call.deadline);
  if (!Number.isFinite(deadlineMs)) fail(`${where}.deadline does not parse as an ISO date with offset`);
  else if (deadlineMs <= checkedEnd) fail(`${where} is already closed on ${data.checked_on}`);
  if (!/^https:\/\//.test(call.url || "")) fail(`${where}.url must be HTTPS`);
  if (!/^https:\/\//.test(call.rules_url || "")) fail(`${where}.rules_url must be HTTPS`);
  if (!call.eligibility || typeof call.eligibility !== "object") fail(`${where}.eligibility must be an object`);
  else if (!call.eligibility.region_scope) fail(`${where}.eligibility.region_scope is required`);
  if (!Array.isArray(call.themes) || call.themes.length === 0) fail(`${where}.themes must be a non-empty list`);
  else for (const theme of call.themes) if (!topicLabels[theme]) fail(`${where} uses theme "${theme}" without a label in theme_labels`);
  if (!Array.isArray(call.tools_required)) fail(`${where}.tools_required must be a list (empty when no tool is required)`);
  if (!Array.isArray(call.submission) || call.submission.length === 0) fail(`${where}.submission must list what to submit`);
  if (!Array.isArray(call.pitch_outline) || call.pitch_outline.length !== 3) fail(`${where}.pitch_outline must have exactly 3 steps`);
  if (!Array.isArray(call.apply_checklist) || call.apply_checklist.length === 0) fail(`${where}.apply_checklist must not be empty`);
  if (!Number.isFinite(call.effort_hours) || call.effort_hours < 1 || call.effort_hours > 80) fail(`${where}.effort_hours must be 1 to 80`);
  if (!["high", "medium"].includes(call.confidence)) fail(`${where}.confidence must be high or medium`);
  if (call.verified_on !== data.checked_on) fail(`${where}.verified_on must match checked_on`);
  if (typeof call.prize_is_cash !== "boolean") fail(`${where}.prize_is_cash must be true or false`);
  if (!(call.cash_prize_usd === null || Number.isFinite(call.cash_prize_usd))) fail(`${where}.cash_prize_usd must be a number or null`);
  if (Number.isFinite(deadlineMs) && call.deadline_label) {
    const days = Math.ceil((deadlineMs - checkedEnd) / 86400000);
    rows.push({ id: where, deadline: call.deadline, days, confidence: call.confidence });
  }
}

if (errors.length) {
  console.error(`Data check FAILED (${errors.length} problem${errors.length === 1 ? "" : "s"}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`Data check PASS: ${data.calls.length} calls, snapshot ${data.checked_on}, schema ${data.schema}`);
for (const row of rows) {
  console.log(`  ${row.id.padEnd(30)} ${row.deadline.padEnd(25)} ${String(row.days).padStart(3)} days from snapshot  ${row.confidence}`);
}
console.log("Effort hours are app estimates, labeled in the data and on both pages.");

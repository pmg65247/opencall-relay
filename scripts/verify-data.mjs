#!/usr/bin/env node
/**
 * Validate the public peer data before tests or deployment.
 * Exits non-zero when a date, required field, or machine-readable fact is missing.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CARD_FIELDS, planningEnd } from "../site-b/relay/peer-agent.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_DEADLINE = "2027-01-11T08:00:00-08:00";

const errors = [];
const data = JSON.parse(readFileSync(path.join(ROOT, "site-b/data/peer.json"), "utf8"));
const fail = (message) => errors.push(message);

if (data.schema !== "teampact-peer/1") fail(`Unexpected schema: ${data.schema}`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(data.checked_on || "")) fail("checked_on must be YYYY-MM-DD");
if (!data.peer || typeof data.peer !== "object") fail("peer must be an object");
if (!data.call || typeof data.call !== "object") fail("call must be an object");
if (!data.labels || typeof data.labels !== "object") fail("labels must be an object");

if (data.peer) {
  const where = "peer";
  for (const field of ["label", "display_name", "note", "region", "role"]) {
    if (typeof data.peer[field] !== "string" || !data.peer[field].trim()) fail(`${where}.${field} must be a non-empty string`);
  }
  if (!/not a real student/i.test(data.peer.note || "")) fail("peer.note must say this is not a real student");
  for (const field of ["is_adult", "students_only"]) {
    if (typeof data.peer[field] !== "boolean") fail(`${where}.${field} must be true or false`);
  }
  for (const field of ["min_hours", "team_max"]) {
    if (!Number.isFinite(data.peer[field]) || data.peer[field] < 1) fail(`${where}.${field} must be a positive number`);
  }
  if (!Array.isArray(data.peer.accepts_modes) || data.peer.accepts_modes.length === 0) fail("peer.accepts_modes must not be empty");
  if (!Array.isArray(data.peer.roles_wanted)) fail("peer.roles_wanted must be a list");
  if (!data.peer.card || typeof data.peer.card !== "object") {
    fail("peer.card must be an object");
  } else {
    const keys = Object.keys(data.peer.card).sort();
    if (JSON.stringify(keys) !== JSON.stringify([...CARD_FIELDS].sort())) fail(`peer.card must have exactly the 10 card fields; found ${keys.join(", ")}`);
    for (const field of ["is_adult", "is_student"]) {
      if (typeof data.peer.card[field] !== "boolean") fail(`peer.card.${field} must be true or false`);
    }
    if (data.peer.card.team_size > data.peer.team_max) fail("peer.card.team_size must not exceed peer.team_max");
    if (data.peer.card.weekly_hours < data.peer.min_hours) fail("peer.card.weekly_hours must meet peer.min_hours");
    for (const list of ["work_modes", "themes", "brings", "needs"]) {
      if (!Array.isArray(data.peer.card[list]) || data.peer.card[list].length === 0) fail(`peer.card.${list} must not be empty`);
    }
    for (const theme of data.peer.card.themes || []) {
      if (!data.labels?.themes?.[theme]) fail(`peer.card theme "${theme}" has no label`);
    }
    for (const skill of [...(data.peer.card.brings || []), ...(data.peer.card.needs || [])]) {
      if (!data.labels?.skills?.[skill]) fail(`peer.card skill "${skill}" has no label`);
    }
    if (data.labels?.roles && !data.labels.roles[data.peer.card.role]) fail(`peer.card role "${data.peer.card.role}" has no label`);
  }
}

if (data.call) {
  const where = "call";
  for (const field of ["id", "name", "organizer", "deadline", "deadline_label", "url", "rules_url", "note", "verified_on", "confidence"]) {
    if (typeof data.call[field] !== "string" || !data.call[field].trim()) fail(`${where}.${field} must be a non-empty string`);
  }
  if (data.call.deadline !== EXPECTED_DEADLINE) fail(`call.deadline is ${data.call.deadline}; expected ${EXPECTED_DEADLINE}`);
  const deadlineMs = Date.parse(data.call.deadline);
  if (!Number.isFinite(deadlineMs)) fail("call.deadline does not parse as an ISO date with offset");
  else if (deadlineMs <= planningEnd(data.checked_on)) fail(`call is already closed on ${data.checked_on}`);
  if (!/^https:\/\//.test(data.call.url || "")) fail("call.url must be HTTPS");
  if (!/^https:\/\//.test(data.call.rules_url || "")) fail("call.rules_url must be HTTPS");
  if (!Array.isArray(data.call.submission) || data.call.submission.length === 0) fail("call.submission must list what to submit");
  if (data.call.verified_on !== data.checked_on) fail("call.verified_on must match checked_on");
  if (!["high", "medium"].includes(data.call.confidence)) fail("call.confidence must be high or medium");
}

if (errors.length) {
  console.error(`Data check FAILED (${errors.length} problem${errors.length === 1 ? "" : "s"}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`Data check PASS: ${data.peer.label} sample peer, schema ${data.schema}, snapshot ${data.checked_on}`);
console.log(`  target call: ${data.call.name} — ${data.call.deadline_label}`);
console.log(`  peer rules: team max ${data.peer.team_max}, min ${data.peer.min_hours} h/week, roles wanted ${data.peer.roles_wanted.join(", ")}`);
console.log("  sample note is present; this is not a real student.");

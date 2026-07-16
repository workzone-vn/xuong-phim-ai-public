import fs from "node:fs";
import path from "node:path";
import { PIPELINE_ROOT } from "./env.mjs";

export const QUEUE_PATH = path.join(PIPELINE_ROOT, "gui", "auto-queue.json");

const filePath = () => process.env.AUTO_QUEUE_PATH || QUEUE_PATH;

function read() {
  try {
    const arr = JSON.parse(fs.readFileSync(filePath(), "utf8"));
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function write(arr) {
  const p = filePath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = p + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(arr, null, 2));
  fs.renameSync(tmp, p);
  return arr;
}

let counter = 0;
function newId() {
  counter += 1;
  return `tq_${Date.now().toString(36)}_${counter.toString(36)}`;
}

export function listQueue() {
  return read();
}

export function addTopic({ topic, note = "", mode = null } = {}) {
  const t = String(topic || "").trim();
  if (!t) throw new Error("topic trống");
  const now = new Date().toISOString();
  const item = { id: newId(), topic: t, note: String(note || ""), mode: mode || null, status: "pending", script_id: null, error: null, created_at: now, updated_at: now };
  const arr = read();
  arr.push(item);
  write(arr);
  return item;
}

export function removeTopic(id) {
  const arr = read();
  const next = arr.filter((x) => x.id !== id);
  write(next);
  return next.length !== arr.length;
}

export function reorderQueue(orderedIds = []) {
  const arr = read();
  const byId = new Map(arr.map((x) => [x.id, x]));
  const ordered = [];
  for (const id of orderedIds) {
    if (byId.has(id)) { ordered.push(byId.get(id)); byId.delete(id); }
  }
  for (const x of arr) if (byId.has(x.id)) ordered.push(x); // leftovers keep relative order
  return write(ordered);
}

export function nextPending() {
  return read().find((x) => x.status === "pending") || null;
}

function mutate(id, patch) {
  const arr = read();
  const i = arr.findIndex((x) => x.id === id);
  if (i < 0) return null;
  arr[i] = { ...arr[i], ...patch, updated_at: new Date().toISOString() };
  write(arr);
  return arr[i];
}

export function markDone(id, script_id) {
  return mutate(id, { status: "done", script_id, error: null });
}

export function markFailed(id, error) {
  return mutate(id, { status: "failed", error: String(error || "lỗi không rõ").slice(0, 500) });
}

export function retry(id) {
  return mutate(id, { status: "pending", error: null });
}

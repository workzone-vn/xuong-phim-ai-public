import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { addTopic, listQueue, removeTopic, reorderQueue, nextPending, markDone, markFailed, retry } from "./autoqueue.mjs";

function tmpQueue() {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aq-")), "auto-queue.json");
  process.env.AUTO_QUEUE_PATH = p;
  return p;
}

test("addTopic appends pending items in order", () => {
  tmpQueue();
  const a = addTopic({ topic: "Context rot" });
  const b = addTopic({ topic: "Cắt chi phí API", note: "ý 4", mode: "informative" });
  assert.equal(a.status, "pending");
  assert.equal(b.mode, "informative");
  const q = listQueue();
  assert.deepEqual(q.map((x) => x.topic), ["Context rot", "Cắt chi phí API"]);
});

test("nextPending returns first pending; markDone/markFailed change status", () => {
  tmpQueue();
  const a = addTopic({ topic: "A" });
  const b = addTopic({ topic: "B" });
  assert.equal(nextPending().id, a.id);
  markDone(a.id, "wz_tiktok_030");
  assert.equal(listQueue()[0].status, "done");
  assert.equal(listQueue()[0].script_id, "wz_tiktok_030");
  assert.equal(nextPending().id, b.id);
  markFailed(b.id, "boom");
  assert.equal(nextPending(), null);
  assert.equal(listQueue()[1].error, "boom");
});

test("retry flips failed back to pending and clears error", () => {
  tmpQueue();
  const a = addTopic({ topic: "A" });
  markFailed(a.id, "x");
  retry(a.id);
  assert.equal(listQueue()[0].status, "pending");
  assert.equal(listQueue()[0].error, null);
});

test("reorderQueue reorders by id list; removeTopic deletes", () => {
  tmpQueue();
  const a = addTopic({ topic: "A" });
  const b = addTopic({ topic: "B" });
  const c = addTopic({ topic: "C" });
  reorderQueue([c.id, a.id, b.id]);
  assert.deepEqual(listQueue().map((x) => x.topic), ["C", "A", "B"]);
  removeTopic(a.id);
  assert.deepEqual(listQueue().map((x) => x.topic), ["C", "B"]);
});

test("listQueue on missing file returns []", () => {
  process.env.AUTO_QUEUE_PATH = path.join(os.tmpdir(), "does-not-exist-" + Math.random().toString(36).slice(2), "q.json");
  assert.deepEqual(listQueue(), []);
});

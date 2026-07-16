import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { listPerf, upsertPerf, bucketDuration, analyze, saveLearnings, loadLearnings, learningsForPrompt } from "./insights.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ins-"));

test("upsertPerf merges by script_id and persists", () => {
  const d = tmp();
  upsertPerf(d, { script_id: "a", views: 100 });
  upsertPerf(d, { script_id: "a", completion_pct: 65 });
  upsertPerf(d, { script_id: "b", views: 5 });
  const all = listPerf(d);
  assert.equal(all.length, 2);
  const a = all.find((x) => x.script_id === "a");
  assert.equal(a.views, 100);
  assert.equal(a.completion_pct, 65);
  assert.ok(a.updated);
});

test("bucketDuration buckets seconds", () => {
  assert.equal(bucketDuration(15), "<20s");
  assert.equal(bucketDuration(25), "20-40s");
  assert.equal(bucketDuration(50), "40-60s");
  assert.equal(bucketDuration(90), ">60s");
});

test("analyze computes averages per dimension and top videos", () => {
  const rows = [
    { script_id: "a", title: "A", platform: "tiktok", duration_sec: 18, completion_pct: 70, views: 1000, shares: 30 },
    { script_id: "b", title: "B", platform: "tiktok", duration_sec: 35, completion_pct: 40, views: 200, shares: 2 },
    { script_id: "c", title: "C", platform: "youtube", duration_sec: 55, completion_pct: 60, views: 500, shares: 10 },
  ];
  const s = analyze(rows);
  assert.equal(s.byPlatform.tiktok.count, 2);
  assert.equal(s.byPlatform.tiktok.avgCompletion, 55); // (70+40)/2
  assert.equal(s.byDuration["<20s"].avgCompletion, 70);
  assert.equal(s.top[0].script_id, "a"); // best completion+views
});

test("learnings save/load + prompt text (general + per platform)", () => {
  const d = tmp();
  assert.equal(learningsForPrompt(d, "tiktok"), ""); // none yet
  saveLearnings(d, { general: ["Hook dạng câu hỏi giữ chân tốt hơn."], tiktok: ["Video dưới 20s có completion cao nhất."], youtube: [] });
  const l = loadLearnings(d);
  assert.equal(l.tiktok.length, 1);
  const p = learningsForPrompt(d, "tiktok");
  assert.match(p, /câu hỏi/);
  assert.match(p, /dưới 20s/);
  const py = learningsForPrompt(d, "youtube");
  assert.match(py, /câu hỏi/); // general still included
  assert.ok(!/dưới 20s/.test(py)); // tiktok-only item excluded
});

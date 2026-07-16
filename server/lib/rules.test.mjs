import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  seedRules, listRules, createRule, updateRule, deleteRule, toggleRule,
  nextRun, dueRules, runRule, scheduleEnabled,
} from "./rules.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "rule-"));
const seq = () => { let n = 0; return () => `r${n++}`; };

test("seedRules returns the two mockup rules", () => {
  const r = seedRules();
  assert.equal(r.length, 2);
  assert.ok(r.some((x) => x.name === "Tin công nghệ AI" && x.enabled));
  assert.ok(r.some((x) => x.name === "Mẹo nấu ăn" && !x.enabled));
});

test("first listRules auto-seeds", () => {
  const d = tmp();
  assert.equal(listRules(d).length, 2);
  assert.ok(fs.existsSync(path.join(d, "rules.json")));
});

test("nextRun adds every_hours to now", () => {
  assert.equal(Date.parse(nextRun({ every_hours: 2 }, 0)), 2 * 3600e3);
  assert.equal(Date.parse(nextRun({ every_hours: 0 }, 0)), 3600e3); // min 1h
});

test("dueRules picks only enabled rules whose next_run has passed", () => {
  const rules = [
    { id: "a", enabled: true, next_run: new Date(1000).toISOString() },
    { id: "b", enabled: false, next_run: new Date(0).toISOString() }, // disabled
    { id: "c", enabled: true, next_run: new Date(5000).toISOString() }, // future
    { id: "d", enabled: true, next_run: null }, // not scheduled yet → not due
  ];
  assert.deepEqual(dueRules(rules, 2000).map((r) => r.id), ["a"]);
});

test("scheduleEnabled sets next_run for enabled rules lacking one", () => {
  const rules = [
    { id: "a", enabled: true, every_hours: 1, next_run: null },
    { id: "b", enabled: false, every_hours: 1, next_run: null },
  ];
  const out = scheduleEnabled(rules, 0);
  assert.equal(Date.parse(out.find((r) => r.id === "a").next_run), 3600e3);
  assert.equal(out.find((r) => r.id === "b").next_run, null);
});

test("create + update + toggle + delete", () => {
  const d = tmp();
  const idFn = seq();
  const r = createRule(d, { name: "New", every_hours: 3, platform: "tiktok" }, idFn);
  assert.equal(r.name, "New");
  assert.equal(r.enabled, false);
  updateRule(d, r.id, { sources: ["https://x"] });
  assert.deepEqual(listRules(d).find((x) => x.id === r.id).sources, ["https://x"]);
  const t = toggleRule(d, r.id);
  assert.equal(t.enabled, true);
  deleteRule(d, r.id);
  assert.equal(listRules(d).find((x) => x.id === r.id), undefined);
});

test("runRule creates an auto draft via injected deps", async () => {
  const d = tmp();
  const idFn = seq();
  const rule = createRule(d, { name: "R", sources: ["AI news"], style_id: "sty_x", platform: "tiktok", format: "short" }, idFn);
  const created = [];
  const deps = {
    generateScriptFromTopic: (topic) => ({ title: `Video: ${topic}`, template: "stickman", mode: "ad", voiceover_vn: "xin chào", duration_sec: 12 }),
    createScript: (obj) => { const s = { id: "wz_x", ...obj }; created.push(s); return s; },
  };
  const out = await runRule(d, rule.id, deps);
  assert.equal(out.ok, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].auto, true);
  assert.equal(created[0].style_id, "sty_x");
  assert.equal(created[0].aspect, "9:16"); // short → 9:16
});

test("runRule: nguồn là URL → crawl nội dung thật rồi truyền sourceText cho generator", async () => {
  const d = tmp();
  const rule = createRule(d, { name: "R", sources: ["https://news.example.com/ai"], style_id: "sty_x", platform: "tiktok", format: "short" }, seq());
  let gotUrl = null, gotOpts = null;
  const deps = {
    fetchSourceText: async (u) => { gotUrl = u; return "Nội dung crawl từ trang."; },
    generateScriptFromTopic: (_topic, opts) => { gotOpts = opts; return { title: "V", template: "stickman", mode: "ad", voiceover_vn: "xin chào", duration_sec: 12 }; },
    createScript: (obj) => ({ id: "wz_x", ...obj }),
  };
  const out = await runRule(d, rule.id, deps);
  assert.equal(out.ok, true);
  assert.equal(gotUrl, "https://news.example.com/ai");
  assert.equal(gotOpts.sourceText, "Nội dung crawl từ trang.");
});

test("runRule: nguồn không phải URL hoặc crawl lỗi → vẫn chạy với sourceText null", async () => {
  const d = tmp();
  const idFn = seq();
  const opts = [];
  const deps = {
    fetchSourceText: async () => { throw new Error("mạng lỗi"); },
    generateScriptFromTopic: (_t, o) => { opts.push(o); return { title: "V", template: "stickman", mode: "ad", voiceover_vn: "xin chào", duration_sec: 12 }; },
    createScript: (obj) => ({ id: "wz_x", ...obj }),
  };
  const r1 = createRule(d, { name: "Chủ đề chay", sources: ["AI news"], platform: "tiktok", format: "short" }, idFn);
  assert.equal((await runRule(d, r1.id, deps)).ok, true); // không phải URL → không crawl
  const r2 = createRule(d, { name: "Crawl hỏng", sources: ["https://die.example.com"], platform: "tiktok", format: "short" }, idFn);
  assert.equal((await runRule(d, r2.id, deps)).ok, true); // crawl throw → nuốt lỗi
  assert.equal(opts[0].sourceText, null);
  assert.equal(opts[1].sourceText, null);
});

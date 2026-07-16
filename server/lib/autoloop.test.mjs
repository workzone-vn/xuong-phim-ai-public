import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runOnce, recordRun, recentRuns } from "./autoloop.mjs";

function tmpRuns() {
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ar-")), "runs.json");
  process.env.AUTO_RUNS_PATH = p;
  return p;
}

function baseDeps(over = {}) {
  const seq = [];
  const updates = [];
  const script = { title: "T", mode: "informative", template: "explainer_list", duration_sec: 38, voiceover_vn: "đọc", captions: [{ t: [0, 38], text: "x" }], hook: { headline: "H" }, sections: [{ number: 1, title: "N", bullets: ["b"] }], recap: { title: "R" } };
  return {
    seq,
    updates,
    deps: {
      nextPending: () => ({ id: "tq_1", topic: "Context rot", mode: null }),
      markDone: (id, sid) => seq.push(`done:${id}:${sid}`),
      markFailed: (id, e) => seq.push(`failed:${id}:${e}`),
      generateScriptFromTopic: (t) => { seq.push(`gen:${t}`); return { ...script }; },
      createScript: (partial) => { seq.push("create"); return { id: "wz_tiktok_099", ...partial }; },
      updateScript: (id, patch) => { seq.push("update"); updates.push(patch); return { id, ...patch }; },
      getScript: (id) => ({ id, ...script }),
      configVoice: () => "Vietnamese_Serene_Man",
      genVO: async ({ voice } = {}) => { seq.push(`vo:${voice}`); return { relPath: "audio/vo.mp3", durationSec: 34 }; },
      voFilePath: () => "/tmp/vo.mp3",
      buildCaptionsFor: () => [{ t: [0, 38], text: "x" }],
      directScenes: () => { seq.push("scenes"); return [{}]; },
      directSfxBeats: () => [0],
      assignStickers: () => [null],
      socialCaption: () => { seq.push("social"); return { title: "t", description: "d", hashtags: [], keywords: [] }; },
      buildRegistry: () => seq.push("registry"),
      renderVideo: async () => { seq.push("render"); return { outRel: "out/wz_tiktok_099.mp4" }; },
      renderCover: () => "cover.png",
      coverArgsFor: () => ({}),
      appendOutput: (e) => seq.push(`output:${e.script_id}`),
      ctaDuration: () => 4,
      log: () => {},
      ...over,
    },
  };
}

test("runOnce happy path runs steps in order and marks done", async () => {
  tmpRuns();
  const { seq, updates, deps } = baseDeps();
  const r = await runOnce(deps);
  const voIdx = seq.findIndex((x) => x.startsWith("vo:"));
  assert.equal(r.script_id, "wz_tiktok_099");
  assert.ok(seq.indexOf("gen:Context rot") < voIdx);
  assert.ok(voIdx < seq.indexOf("render"));
  assert.ok(seq.includes("vo:Vietnamese_Serene_Man"), "genVO must receive the configured auto_loop voice");
  assert.ok(seq.includes("output:wz_tiktok_099"));
  assert.ok(seq.some((x) => x.startsWith("done:tq_1:wz_tiktok_099")));
  // Bước 4: phải bật cờ để render thực sự dùng SFX + sticker (không bật → Root.tsx bỏ qua).
  assert.ok(updates.some((p) => p.sfx_mode === "auto"), "must enable sfx_mode so beats render");
  assert.ok(updates.some((p) => p.stickers_on === true), "must enable stickers_on so stickers render");
  // Bước 5: phải sinh & lưu caption TikTok.
  assert.ok(seq.includes("social"), "must generate TikTok caption");
  assert.ok(updates.some((p) => p.social), "must persist social caption on the script");
  assert.equal(recentRuns()[0].status, "ok");
});

test("runOnce returns skipped when queue empty", async () => {
  tmpRuns();
  const { deps } = baseDeps({ nextPending: () => null });
  const r = await runOnce(deps);
  assert.equal(r.skipped, true);
});

test("runOnce marks failed and does not render when script generation fails", async () => {
  tmpRuns();
  const { seq, deps } = baseDeps({ generateScriptFromTopic: () => { throw new Error("bad json"); } });
  const r = await runOnce(deps);
  assert.equal(r.failed, true);
  assert.ok(!seq.includes("render"));
  assert.ok(seq.some((x) => x.startsWith("failed:tq_1:")));
  assert.equal(recentRuns()[0].status, "failed");
});

test("runOnce marks failed when render throws", async () => {
  tmpRuns();
  const { seq, deps } = baseDeps({ renderVideo: async () => { throw new Error("render exit 1"); } });
  const r = await runOnce(deps);
  assert.equal(r.failed, true);
  assert.ok(seq.some((x) => x.startsWith("failed:tq_1:")));
});

test("recordRun keeps newest first and caps at 20", () => {
  tmpRuns();
  for (let i = 0; i < 25; i++) recordRun({ status: "ok", topic: "t" + i });
  const runs = recentRuns();
  assert.equal(runs.length, 20);
  assert.equal(runs[0].topic, "t24");
});

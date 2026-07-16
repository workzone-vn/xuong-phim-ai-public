import { test } from "node:test";
import assert from "node:assert/strict";
import {
  migrateSettings, nextCtaId, addCta, updateCta, deleteCta, setCtaAudio, ctaNarrationText, getCta, ctaScriptPatch,
} from "./settings.mjs";

test("migrateSettings wraps legacy cta fields into one preset", () => {
  const out = migrateSettings({ cta_text: "Hỏi ngay", cta_subtext: "workzone.vn", music_path: "audio/m.mp3" });
  assert.equal(out.ctas.length, 1);
  assert.equal(out.ctas[0].id, "cta_001");
  assert.equal(out.ctas[0].label, "Mặc định");
  assert.equal(out.ctas[0].cta_text, "Hỏi ngay");
  assert.equal(out.ctas[0].cta_subtext, "workzone.vn");
  assert.equal(out.ctas[0].audio, null);
  assert.equal(out.default_cta_id, "cta_001");
  assert.equal(out.music_path, "audio/m.mp3");
  assert.ok(!("cta_text" in out) && !("cta_subtext" in out));
});

test("migrateSettings leaves already-migrated settings unchanged", () => {
  const src = { ctas: [{ id: "cta_002", label: "X", cta_text: "a", cta_subtext: "b", voice: "Algenib", audio: null }], default_cta_id: "cta_002", music_path: null };
  const out = migrateSettings(src);
  assert.deepEqual(out.ctas, src.ctas);
  assert.equal(out.default_cta_id, "cta_002");
});

test("migrateSettings on empty object yields empty library", () => {
  const out = migrateSettings({});
  assert.deepEqual(out.ctas, []);
  assert.equal(out.default_cta_id, null);
  assert.equal(out.music_path, null);
});

test("nextCtaId increments zero-padded max suffix", () => {
  assert.equal(nextCtaId([]), "cta_001");
  assert.equal(nextCtaId([{ id: "cta_001" }, { id: "cta_009" }]), "cta_010");
  assert.equal(nextCtaId([{ id: "cta_042" }]), "cta_043");
});

test("addCta creates preset, becomes default when first", () => {
  const s0 = { ctas: [], default_cta_id: null, music_path: null };
  const s1 = addCta(s0, { label: "A", cta_text: "x", cta_subtext: "y", voice: "Algenib" });
  assert.equal(s1.ctas.length, 1);
  assert.equal(s1.ctas[0].id, "cta_001");
  assert.equal(s1.ctas[0].audio, null);
  assert.equal(s1.default_cta_id, "cta_001");
  const s2 = addCta(s1, { label: "B", cta_text: "p", cta_subtext: "q", voice: "Kore" });
  assert.equal(s2.ctas[1].id, "cta_002");
  assert.equal(s2.default_cta_id, "cta_001"); // default not stolen
});

test("updateCta clears audio when text/voice changes, keeps it otherwise", () => {
  const baked = { id: "cta_001", label: "A", cta_text: "x", cta_subtext: "y", voice: "Algenib", audio: { path: "audio/cta_cta_001.mp3", duration: 4 } };
  const s = { ctas: [baked], default_cta_id: "cta_001", music_path: null };
  const changedText = updateCta(s, "cta_001", { cta_text: "z" });
  assert.equal(changedText.ctas[0].audio, null);
  assert.equal(changedText.ctas[0].cta_text, "z");
  const labelOnly = updateCta(s, "cta_001", { label: "New label" });
  assert.deepEqual(labelOnly.ctas[0].audio, baked.audio); // unchanged
  assert.equal(labelOnly.ctas[0].label, "New label");
});

test("updateCta returns settings unchanged for unknown id", () => {
  const s = { ctas: [], default_cta_id: null, music_path: null };
  assert.deepEqual(updateCta(s, "nope", { label: "x" }), s);
});

test("setCtaAudio sets the audio object", () => {
  const s = { ctas: [{ id: "cta_001", label: "A", cta_text: "x", cta_subtext: "y", voice: "Algenib", audio: null }], default_cta_id: "cta_001", music_path: null };
  const out = setCtaAudio(s, "cta_001", { path: "audio/cta_cta_001.mp3", duration: 4.2 });
  assert.deepEqual(out.ctas[0].audio, { path: "audio/cta_cta_001.mp3", duration: 4.2 });
});

test("deleteCta removes and reassigns default", () => {
  const s = { ctas: [{ id: "cta_001", audio: null }, { id: "cta_002", audio: null }], default_cta_id: "cta_001", music_path: null };
  const out = deleteCta(s, "cta_001");
  assert.equal(out.ctas.length, 1);
  assert.equal(out.ctas[0].id, "cta_002");
  assert.equal(out.default_cta_id, "cta_002");
  const empty = deleteCta(out, "cta_002");
  assert.deepEqual(empty.ctas, []);
  assert.equal(empty.default_cta_id, null);
});

test("ctaNarrationText joins chính + phụ, trims, handles empty subtext", () => {
  assert.equal(ctaNarrationText({ cta_text: "Nhắn tin ngay", cta_subtext: "workzone.vn" }), "Nhắn tin ngay. workzone.vn");
  assert.equal(ctaNarrationText({ cta_text: "Chỉ chính", cta_subtext: "" }), "Chỉ chính");
  assert.equal(ctaNarrationText({ cta_text: "  A  ", cta_subtext: "  B  " }), "A. B");
});

test("addCta + updateCta handle brand fields; brand edits keep audio", () => {
  const s0 = { ctas: [], default_cta_id: null, music_path: null };
  const s1 = addCta(s0, { label: "A", cta_text: "x", cta_subtext: "y", voice: "Algenib", brand_text: "WORK ZONE" });
  assert.equal(s1.ctas[0].brand_text, "WORK ZONE");
  assert.equal(s1.ctas[0].brand_logo, null);
  const baked = { ...s1, ctas: [{ ...s1.ctas[0], audio: { path: "audio/cta_cta_001.mp3", duration: 4 } }] };
  const s2 = updateCta(baked, "cta_001", { brand_logo: "images/brand/cta_001.png" });
  assert.equal(s2.ctas[0].brand_logo, "images/brand/cta_001.png");
  assert.deepEqual(s2.ctas[0].audio, baked.ctas[0].audio); // brand không đụng giọng đọc
});

test("brand là một-trong-hai: set text xoá logo, set logo xoá text; gỡ logo giữ nguyên text", () => {
  const s0 = { ctas: [{ id: "cta_001", label: "A", cta_text: "x", cta_subtext: "y", voice: "V", audio: null, brand_text: null, brand_logo: "images/brand/a.png" }], default_cta_id: "cta_001", music_path: null };
  const t1 = updateCta(s0, "cta_001", { brand_text: "WORK ZONE" });
  assert.equal(t1.ctas[0].brand_text, "WORK ZONE");
  assert.equal(t1.ctas[0].brand_logo, null); // chữ đè ảnh
  const t2 = updateCta(t1, "cta_001", { brand_logo: "images/brand/b.png" });
  assert.equal(t2.ctas[0].brand_logo, "images/brand/b.png");
  assert.equal(t2.ctas[0].brand_text, null); // ảnh đè chữ
  const t3 = updateCta(t2, "cta_001", { brand_logo: null }); // gỡ logo
  assert.equal(t3.ctas[0].brand_logo, null);
  assert.equal(t3.ctas[0].brand_text, null); // không hồi sinh chữ cũ
  const t4 = updateCta(t1, "cta_001", { brand_text: "" }); // xoá chữ
  assert.equal(t4.ctas[0].brand_text, "");
  assert.equal(t4.ctas[0].brand_logo, null);
});

test("ctaScriptPatch maps CTA fields to the script patch (audio + text + brand)", () => {
  const cta = {
    id: "cta_002", label: "WZ", cta_text: "Nhắn ngay", cta_subtext: "workzone.vn", voice: "Algenib",
    audio: { path: "audio/cta_cta_002.mp3", duration: 6.1 }, brand_text: "WORK ZONE", brand_logo: "images/brand/cta_002.png",
  };
  assert.deepEqual(ctaScriptPatch(cta), {
    cta_text: "Nhắn ngay", cta_subtext: "workzone.vn", cta_audio_path: "audio/cta_cta_002.mp3",
    brand_text: "WORK ZONE", brand_logo: "images/brand/cta_002.png",
  });
  // CTA chưa bake giọng / chưa có brand → null, không phải undefined
  assert.deepEqual(ctaScriptPatch({ id: "cta_001", cta_text: "A", cta_subtext: "" }), {
    cta_text: "A", cta_subtext: "", cta_audio_path: null, brand_text: null, brand_logo: null,
  });
});

test("getCta returns the matching cta or null", () => {
  const s = { ctas: [{ id: "cta_001", label: "A" }], default_cta_id: "cta_001", music_path: null };
  assert.equal(getCta(s, "cta_001").label, "A");
  assert.equal(getCta(s, "nope"), null);
});

test("migrateSettings: anim_engine mặc định 'local', giữ giá trị đã lưu", () => {
  assert.equal(migrateSettings({}).anim_engine, "local");
  assert.equal(migrateSettings({ anim_engine: "veo3.1-fast" }).anim_engine, "veo3.1-fast");
});

test("migrateSettings: anim_engine đã lưu nhưng model không còn tồn tại → đổi sang model thay thế/local", () => {
  // doubao-seedance-2-5 từng có trong danh sách nhưng CometAPI không có model này (503 model_not_found)
  // → remap sang doubao-seedance-2-0 để user không bị kẹt với engine hỏng.
  assert.equal(migrateSettings({ anim_engine: "doubao-seedance-2-5" }).anim_engine, "doubao-seedance-2-0");
  // Engine lạ không có trong ANIM_ENGINES → về local (an toàn, miễn phí).
  assert.equal(migrateSettings({ anim_engine: "model-la-hoac" }).anim_engine, "local");
});

test("migrateSettings adds sfx defaults and respects provided values", () => {
  const def = migrateSettings({});
  assert.equal(def.sfx_mode, "off"); // Xưởng Phim AI không dùng SFX — mặc định tắt
  assert.equal(def.sfx_volume, 0.5);
  assert.equal(def.sfx_transition, "sfx/whoosh-soft.mp3");
  assert.equal(def.sfx_impact, "sfx/ding.mp3");
  const custom = migrateSettings({ ctas: [], default_cta_id: null, sfx_mode: "off", sfx_volume: 0.4, sfx_transition: "sfx/pop.mp3", sfx_impact: "sfx/boom.mp3" });
  assert.equal(custom.sfx_mode, "off");
  assert.equal(custom.sfx_volume, 0.4);
  assert.equal(custom.sfx_transition, "sfx/pop.mp3");
  assert.equal(custom.sfx_impact, "sfx/boom.mp3");
});

import { migrateSettings as _migrateForAuto } from "./settings.mjs";
import { DEFAULT_VOICE as _DV } from "../../shared/voices.mjs";

test("migrateSettings adds default auto_loop block", () => {
  const s = _migrateForAuto({});
  assert.equal(s.auto_loop.enabled, false);
  assert.equal(s.auto_loop.interval_hours, 12);
  assert.equal(s.auto_loop.voice, _DV);
  assert.equal(s.auto_loop.last_run_at, null);
  assert.equal(s.auto_loop.next_run_at, null);
});

test("migrateSettings preserves existing auto_loop values", () => {
  const s = _migrateForAuto({ auto_loop: { enabled: true, interval_hours: 6, voice: "Algenib", last_run_at: "2026-06-21T00:00:00.000Z", next_run_at: "2026-06-21T06:00:00.000Z" } });
  assert.equal(s.auto_loop.enabled, true);
  assert.equal(s.auto_loop.interval_hours, 6);
  assert.equal(s.auto_loop.voice, "Algenib");
  assert.equal(s.auto_loop.last_run_at, "2026-06-21T00:00:00.000Z");
});

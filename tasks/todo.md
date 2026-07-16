# Xưởng Phim AI — Todo

Spec: `docs/superpowers/specs/2026-07-04-xuong-phim-ai-design.md`
Plan: `docs/superpowers/plans/2026-07-04-xuong-phim-ai.md`

## Tasks
- [x] T1 — Vendor engine (Remotion templates + shared + server). 177 tests green, server boots, 4 seed projects.
- [ ] T2 — Style-aware `buildScenePrompt`
- [ ] T3 — `styles.mjs` library
- [ ] T4 — `ctas.mjs` library (reconcile with existing `settings.mjs` CTA helpers)
- [ ] T5 — `rules.mjs` + scheduling (reconcile with existing `autoloop-scheduler.mjs`)
- [ ] T6 — Server routes + style-aware illustrate + scheduler boot
- [ ] T7 — Frontend scaffold + theme + Window + Manager
- [ ] T8 — Styles screen
- [ ] T9 — CTA screen
- [ ] T10 — Automation screen
- [ ] T11 — Project wizard: Step 0 + generation orchestration
- [ ] T12 — Project wizard: Step 1 Timeline
- [ ] T13 — Project wizard: Step 2 Preview + render + export
- [ ] T14 — Settings modal
- [ ] T15 — E2E dry smoke + design fidelity

## Notes / discoveries
- Reference already has: `autoloop-scheduler.mjs` (`createScheduler`), `autoloop.mjs`, `autoqueue.mjs`, and CTA-on-disk helpers in `settings.mjs`. Reconcile new libs with these rather than duplicating.
- Path rewiring done: flattened `gui/shared`→`shared`, `gui/server`→`server`; `PIPELINE_ROOT`=repo root; `SCRIPTS_DIR`=repo/scripts; `WEB_DIST`=repo/web/dist; src imports `../../shared/`.
- Design fonts are SERIF display (Cormorant Garamond 500) — not sans. Primary `#FE2C55` on `#121212`.

## Tasks (final)
- [x] T1 Vendor engine · [x] T2 style-aware prompt · [x] T3 styles.mjs · [x] T4 CTA (reuse settings.mjs)
- [x] T5 rules + scheduler · [x] T6 routes + scheduler boot · [x] T7 scaffold/Manager
- [x] T8 Styles · [x] T9 CTA · [x] T10 Automation · [x] T11-13 Project wizard · [x] T14 Settings · [x] T15 verify

## Review
**Delivered:** self-contained `xuong-phim-ai` (React 19 + Remotion 4 + Vite + Express) — the
Claude Design UI wired to the real stickman pipeline.

**Verified in browser (Chrome MCP):**
- Manager, Styles (builtin-delete guard), CTA (2 seeded, default radio), Automation
  (rules + pink toggle + scheduler next_run + auto-draft) — all faithful to the mockup
  (dark #121212, TikTok-red #FE2C55, Cormorant Garamond serif display, mono codes).
- Project wizard: Kịch bản (config panel + Tạo video) → Timeline (4 REAL generated stickman
  scene images + audio equalizer + CTA endcard) → Xem trước (**@remotion/player renders the
  live Stickman composition** — character, WORK ZONE watermark, "Quá tải" kicker, karaoke
  subtitle). No console errors.

**Verified logic:** real Remotion render → `out/wz_tiktok_900.mp4` (18.03s, 12.7 MB, valid).
205 unit tests green (196 node + ... ) + 8 web format tests. Full `vite build` green.

**Notes / follow-ups:**
- Full live "Tạo video" generation (real MiniMax TTS + Composio images on a fresh project)
  is wired and keys are present, but not exercised in QA to avoid burning API credits without
  explicit go-ahead. Each sub-step (tts/illustrate/render) is individually proven.
- Automation "Chạy ngay" scrapes via the vendored director (needs the `claude` CLI for topic
  generation); scheduler runs enabled rules on a 60s tick.
- Phase 2 (deferred): TikTok publish API; footer Back/Next in wizard (rail nav covers it).

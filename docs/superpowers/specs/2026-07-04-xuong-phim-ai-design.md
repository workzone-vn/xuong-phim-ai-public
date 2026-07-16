# Xưởng Phim AI — Design Spec

**Date:** 2026-07-04
**Status:** Draft for review
**Author:** Claude (autonomous, per user directive "tự viết spec, writing plan, code và test — dùng đúng logic, đúng design")

---

## 1. Purpose

Build **Xưởng Phim AI** — a desktop-class web studio that turns a Vietnamese script
into a narrated, AI-illustrated **stickman cartoon video** for TikTok/YouTube. The app
must match the Claude Design mockup (`Xưởng Phim AI.dc.html`) faithfully (**đúng design**)
and be driven by the **real, proven generation pipeline** from
`/Users/n/Code/WZ/wz-claude-video-pineline` (**đúng logic**) — not a mock.

This is not a greenfield pipeline. The reference repo already contains a battle-tested
engine: Remotion 4 templates (incl. `Stickman`), pure tested shared logic (`gui/shared`),
and an Express server (`gui/server`) that does real TTS, real AI image generation
(Composio → Gemini image), forced-alignment captions (Whisper), and Remotion render.
Our job is to **reskin + reorganize** that engine behind the new design and **add the
library concepts** the design introduces (reusable Styles/Characters, CTA library,
Automation rules).

### Success criteria

1. All 5 screens + the 3-step Project wizard from the mockup render pixel-faithfully
   (dark `#121212`, TikTok-red `#FE2C55`, Cormorant Garamond serif display, Inter body,
   JetBrains mono; 1200×774 desktop window chrome; all Vietnamese labels verbatim).
2. The Project wizard performs **real** generation of a stickman video end-to-end:
   Script → (real TTS + Whisper caption timing + Claude scene direction + Composio image
   gen) → Timeline → (Remotion render) → downloadable MP4.
3. Styles/Characters defined in the Styles screen actually change the character/style
   prompt injected into image generation (the `STICKMAN_STYLE` seam becomes data-driven).
4. CTA library entries are reusable and attach to a project's end card.
5. Runs keyless in a **dry mode** (`TTS_DRY=1`, silent VO, placeholder images) so the
   whole flow is testable without paid API keys; runs fully with MiniMax + Composio keys.
6. `npm test` green (ported shared tests + new lib tests); frontend builds; a dry-run
   end-to-end smoke test produces an MP4.

### Non-goals (this spec)

- Electron desktop packaging (reference has it; we drop it — web app only).
- Non-stickman templates (kinetic/explainer_list/spatial_flow). The engine keeps them,
  but the Xưởng Phim AI UI is **stickman-only** — every project is a stickman video.
- TikTok publishing API integration (reference has `tiktok.mjs`; out of scope — the
  "Chia sẻ" button + AI post suggestions are enough).

---

## 2. Architecture

### 2.1 Repository layout

The product is **self-contained** in `/Users/n/Code/WZ/xuong-phim-ai`. We **vendor** the
proven engine (copy, not cross-repo import) so the product owns its logic and is
launchable on its own. One npm package at repo root (mirrors the reference's single-package
design: React 19 + Remotion 4.0.454 + Vite 6 + Express).

```
xuong-phim-ai/
├── package.json                 # single package; scripts: dev, gui, test, render, build
├── remotion.config.ts
├── tsconfig.json
├── src/                         # Remotion side (VENDORED, stickman-focused)
│   ├── Root.tsx                 # registers compositions from data/scripts.json
│   ├── brand/tokens.ts          # video BRAND tokens (bg gradient, accents, fonts)
│   ├── templates/Stickman.tsx   # the video template (unchanged logic)
│   ├── templates/CoverCard.tsx  # feed cover still
│   └── components/              # Stickman{EndCard,Wordmark}, Karaoke, Soundtrack, ...
│   └── data/scripts.json        # auto-generated registry
├── server/                      # Express API (VENDORED from gui/server + EXTENDED)
│   ├── index.mjs                # routes
│   └── lib/                     # tts, composio, stickmanImages, director, whisper,
│                                #   render, registry, scripts, settings, env, +NEW libs
├── shared/                      # pure logic (VENDORED from gui/shared, has unit tests)
│   ├── captions.mjs scenes.mjs keywords.mjs voices.mjs aspect.mjs sfx*.mjs ...
│   └── *.test.mjs
├── web/                         # NEW design-faithful React frontend (Vite)
│   ├── index.html vite.config.ts
│   └── src/
│       ├── main.tsx App.tsx
│       ├── theme/tokens.ts      # the --wz-* dark tokens + fonts (from design)
│       ├── theme/global.css
│       ├── api.ts               # typed fetch wrappers → server
│       ├── store.ts             # app state (view, tabs, project cache)
│       ├── screens/{Manager,Styles,Cta,Automation,Project}.tsx
│       ├── screens/project/{StepScript,StepTimeline,StepPreview}.tsx
│       ├── components/          # Window chrome, Button, Card, Pill, Switch, Dropdown,
│       │                        #   Modal, SceneCard, AudioBar, PreviewPlayer, ...
│       └── player/PlayerComposition.tsx  # @remotion/player wrapper (bare preview)
├── public/                      # audio/, images/, music/, assets/ (runtime media)
├── data/                        # NEW json persistence: styles.json, ctas.json, rules.json
├── scripts/                     # wz_*.json canonical scripts (project store) + build-registry
├── docs/superpowers/specs/      # this file + plan
└── tasks/                       # todo.md, lessons.md
```

> Rename note: reference used `gui/server`, `gui/shared`, `gui/web`. We flatten to
> `server/`, `shared/`, `web/` and fix relative imports (Remotion templates import
> `../../shared/scenes.mjs` etc.). This is a mechanical path change done during vendoring.

### 2.2 Process model

- **Backend** (`server/index.mjs`) on `:7777` — the single source of truth for all
  data (projects/scripts, styles, ctas, rules, settings/keys) and all generation
  (TTS, image, render). Reused wholesale from the reference; extended with new routes.
- **Frontend** (`web/`) on `:5173` (Vite dev) — pure view layer, all state derived from
  API calls; proxies `/api` → `:7777`. Production: `vite build` → served statically by
  Express.
- `npm run gui` runs both (concurrently), matching the reference. `TTS_DRY=1 npm run gui`
  for keyless testing.

### 2.3 Why vendor instead of cross-repo import

Cross-repo relative imports are fragile and make the product non-launchable in isolation.
Vendoring makes `xuong-phim-ai` a real, shippable product. The tradeoff (divergence from
the reference over time) is acceptable — this is a new product, not a fork we must keep
in lockstep.

---

## 3. Data models

Persisted as JSON files under `data/` (styles, ctas, rules) and `scripts/wz_*.json`
(projects). This matches the reference's file-based script store and keeps the app
zero-infra.

### 3.1 Project (⇄ `scripts/wz_tiktok_NNN.json`)

The design's "project" **is** a pipeline script with UI metadata. We extend the existing
script schema rather than invent a parallel model.

```jsonc
{
  "id": "wz_tiktok_042",
  "code": "WZ-7K4A",              // NEW: short display code (design shows this)
  "title": "…",
  "template": "stickman",         // always stickman in this app
  "mode": "ad",
  "format": "short",              // NEW alias → 9:16 (short) | 16:9 (long)
  "aspect": "9:16",
  "platform": "tiktok",           // NEW: tiktok | youtube (affects optimize + suggestions)
  "style_id": "sty_sticky",       // NEW: FK → data/styles.json
  "cta_id": "cta_default",        // NEW: FK → data/ctas.json (snapshot to cta_text/sub on gen)
  "duration_sec": 18,
  "voiceover_vn": "…",
  "script_raw": "…",              // NEW: user's original narrative (before spokenize)
  "captions": [ { "t":[s,e], "text", "words":[{t,text}] } ],
  "scenes": [ { "prompt", "kicker?", "fx?", "keywords?", "t?", "image?" } ],
  "cta_text": "…", "cta_subtext": "…", "cta_duration": 4, "cta_audio_path": null,
  "width": 1080, "height": 1920, "fps": 30,
  "voice": "Vietnamese_Serene_Man",   // MiniMax default (matches Settings modal)
  "music_path": null, "music_volume": 0.12,
  "auto": false,                  // NEW: created by an automation rule (draft)
  "status": "draft",              // NEW derived: draft | voiced | rendered
  "updated": "…"                  // NEW: ISO timestamp
}
```

Derived (server or client): `formatBadge` (9:16/16:9), `statusLabel`
(Bản nháp / Đã tạo giọng / Đã xuất), `wordCount`, `estLabel`.

### 3.2 Style (`data/styles.json`) — NEW

The design's Styles library generalizes the reference's single hard-coded `STICKMAN_STYLE`
constant into reusable, editable, per-channel style definitions with named characters.

```jsonc
{
  "id": "sty_sticky",
  "name": "Sticky Man",
  "context": "…",                 // "Bối cảnh chung" — space/color/light/style applied to every scene
  "chars": [
    { "id":"ch_1", "name":"Nhân vật chính", "prompt":"…character appearance…", "img": null }
  ],
  "img": null,                    // representative style image (generated)
  "builtin": true                 // seed styles cannot be deleted (can be duplicated)
}
```

**Integration seam (critical):** `buildScenePrompt(scene, aspect)` in
`server/lib/stickmanImages.mjs` currently prepends the constant `STICKMAN_STYLE`.
We change it to `buildScenePrompt(scene, aspect, style)` where the character+context
description is composed from the project's `style` (its `context` + concatenated `chars[].prompt`).
When no style is provided, it **falls back to the original `STICKMAN_STYLE` constant** so
the engine and its tests keep working. The scene `prompt` still describes only
action/setting (never appearance) — same director contract.

Seed styles (from the mockup): `Sticky Man` (default, = original STICKMAN_STYLE),
`3D Character`, `Màu nước` (watercolor), `Thú Vui Nhộn` (3 characters).

### 3.3 Character — nested in Style (`chars[]`), see above.

### 3.4 CTA (`data/ctas.json`) — NEW

```jsonc
{
  "id": "cta_default",
  "name": "Mặc định",
  "main": "workzone.ai.vn",       // → cta_text
  "sub": "…",                     // → cta_subtext
  "voice_path": null,             // generated CTA VO (cta_audio_path)
  "voice_dur": 0,
  "is_default": true              // used for new projects; exactly one default
}
```

### 3.5 Automation rule (`data/rules.json`) — NEW (Phase 2)

```jsonc
{
  "id": "rule_1", "name": "Tin công nghệ AI",
  "sources": ["https://…"], "every_hours": 1,
  "platform": "tiktok", "format": "short", "style_id": "sty_sticky",
  "enabled": true, "next_run": "…"
}
```

"Chạy ngay" / scheduled tick → scrape source → spokenize → create a **draft** project
(`auto:true`). Reuses the reference's `autoloop`/`director` scrape+draft logic where
possible. **Real background scheduling ships in Phase 1**: a server-side scheduler
(`server/lib/scheduler.mjs`) ticks on an interval, checks each enabled rule's
`next_run`, runs due rules, and updates `next_run = now + every_hours`. The scheduler
starts with the server and persists `next_run` across restarts via `data/rules.json`.
"Chạy ngay" runs a rule immediately regardless of schedule.

### 3.6 Settings (`data/settings.json` + `.env`)

Per the mockup's Settings modal: a single **MiniMax API Key** field (TTS), plus (added
because image gen needs it) a **Composio API Key + MCP URL**. Voice is fixed to
`Vietnamese_Serene_Man` (MiniMax), shown read-only exactly as the mockup states.
Keys stored via the reference's `env.mjs` (`.env`) + `settings.mjs`.

---

## 4. Screens & flows (đúng design)

Window chrome (all screens): 1200×774 rounded window on radial-gradient backdrop,
44px title bar with macOS traffic lights + film-camera gradient logo + "Xưởng Phim AI"
wordmark (Cormorant serif) + gear Settings button. `data-theme="dark"` always.

### 4.1 Manager (`view=manager`) — home

Project gallery. Sticky header: eyebrow "Xưởng phim", H1 "Dự án video" (serif 34px),
subtitle; buttons Tự động / Style / CTA / **Dự án mới**. Responsive grid of 88px project
cards (thumb from first scene image or hue placeholder, title, status pill + dot, mono
format badge, mono code, ⋯ menu → Nhân bản / Xoá dự án, amber auto-badge if `auto`).
Actions → real API: list/duplicate/delete scripts; open → Project view (new tab).

### 4.2 Styles (`view=styles`) — image-style library

List of style cards: inline-editable name, char count, "Tạo ảnh" (generate representative
image via Composio using composed prompt), delete; "Bối cảnh chung" textarea; Characters
list (56px swatch, name, prompt textarea, per-char "Tạo ảnh", delete); "Thêm nhân vật";
"Style mới". All persisted to `data/styles.json`. "Tạo ảnh" calls a new
`POST /api/styles/:id/preview-image` (and `/chars/:cid/preview-image`).

### 4.3 CTA (`view=cta`) — call-to-action library

Two-column CTA cards: default radio (exactly one default), Tên/CTA chính/CTA phụ inputs,
"Tạo giọng đọc" (real TTS of `main`/`sub` → voice_path, shows "có giọng · Ns"), Xoá.
Persisted to `data/ctas.json`.

### 4.4 Automation (`view=auto`)

Rule cards (name, meta line, on/off switch, source chips, status, "Lần tới", "Chạy ngay"),
"Lịch mới", and an auto-drafts list. Ships full: UI + persistence + "Chạy ngay"
(synchronous draft creation) **and real background scheduling** (`scheduler.mjs` runs due
enabled rules and advances `next_run`). Auto-created drafts appear in the "Nháp tạo tự
động" list and in the Manager with an amber auto-badge.

### 4.5 Project (`view=project`) — the editor

Tab strip (open projects, grid button → Manager, + new), 3-step rail
(Kịch bản / Timeline / Xem trước, steps 1–2 locked until `hasVoice`), footer Back/Next,
full-screen generating overlay, scene lightbox.

**Step 0 — Kịch bản.** Left: Tên video, URL fetch ("Lấy nội dung" → real fetch/scrape),
script textarea, "Tối ưu hoá nội dung" (real spokenize/revise for platform), word/dur
estimate. Right config panel: Định dạng (Dọc 9:16 / Ngang 16:9), Nền tảng (TikTok/YouTube),
Style ảnh dropdown (from styles library, "Quản lý" → Styles), CTA cuối video (from CTA
library). **Next = "Tạo video"** → if no key, open Settings; else run the real generation
sequence with the overlay:
  1. `POST /api/scripts/:id` save script → spokenize `voiceover_vn`.
  2. `POST /api/scripts/:id/tts` → MiniMax VO + Whisper forced-align captions.
  3. `POST /api/scripts/:id/illustrate` → Claude director splits captions into scenes +
     Composio generates one stickman image per scene (using project's Style).
  → sets `hasVoice`, advances to Step 1. Overlay stages: "Đang tạo giọng đọc…" then
  "Đang vẽ ảnh & căn timeline…" driven by real SSE progress.

**Step 1 — Timeline.** Audio player (real VO, equalizer), scene board (real generated
images, scene number, timecode from captions, per-scene regen → `POST /scene-image`,
multi-select + "Tạo lại ảnh hàng loạt" → `GET /gen-scene-images?indices=…` SSE), endcard
tile (CTA). Lightbox shows narration + image prompt + "Đổi ảnh khác".

**Step 2 — Xem trước.** Left: **real `@remotion/player`** preview of the Stickman
composition (bare or full). Right export panel: format/duration/scene·style·cta summary,
Chất lượng (1080/2K/4K), "Ghép & xuất video" → `GET /api/scripts/:id/render` SSE →
"Tải video" (download MP4) + "Chia sẻ". "AI gợi ý đăng bài" (TikTok/YouTube) → real
`/api/.../social` suggestions with cover + copyable caption/hashtags.

---

## 5. Backend changes (đúng logic + extensions)

Reused as-is (the real logic): `tts.mjs`, `composio.mjs`, `director.mjs`, `whisper.mjs`,
`render.mjs`, `registry.mjs`, `scripts.mjs`, `captions/scenes/keywords/voices` (shared),
`Stickman.tsx` + components, `Root.tsx`.

New/changed:

1. **`stickmanImages.mjs`**: `buildScenePrompt(scene, aspect, style?)` — compose character
   description from `style` (context + chars), fall back to constant. `genSceneImages`/
   `genOneSceneImage` accept and thread `style`. **TDD**: new tests assert (a) fallback
   equals old behavior, (b) style context + char prompts appear in output, (c) still
   no-text/no-grid/full-frame constraints and no appearance leaked from scene prompt.
2. **`styles.mjs`** (new lib + tests): CRUD on `data/styles.json`, seed defaults,
   `resolveStyle(id)`, `composeStylePrompt(style)`. Guard builtin deletion.
3. **`ctas.mjs`** (new lib + tests): CRUD on `data/ctas.json`, single-default invariant,
   `applyCtaToScript(script, cta)`.
4. **`rules.mjs`** (new lib + tests): CRUD + `runRule` (creates a draft project from a
   scraped source) + pure `dueRules(rules, now)` / `nextRun(rule, now)` scheduling helpers.
5. **`scheduler.mjs`** (new lib + tests): `startScheduler({intervalMs, now})` interval loop
   that runs `dueRules` and advances `next_run`; pure tick function tested with injected
   clock. Started from `index.mjs` on boot.
5. **Routes** in `index.mjs`:
   - `GET/POST/PUT/DELETE /api/styles`, `/api/styles/:id/duplicate`,
     `POST /api/styles/:id/preview-image`, `POST /api/styles/:id/chars/:cid/preview-image`
   - `GET/POST/PUT/DELETE /api/ctas`, `POST /api/ctas/:id/voice`, `PUT /api/ctas/default`
   - `GET/POST/PUT/DELETE /api/rules`, `POST /api/rules/:id/run`
   - existing: `/api/scripts…`, `/tts`, `/illustrate`, `/gen-scene-images`, `/scene-image`,
     `/render`, `/social`, `/spokenize`, `/revise-script`, `/keys`, `/settings`, `/projects`
   - project `illustrate` reads the project's `style_id` → passes resolved style into
     `genSceneImages`.

---

## 6. Frontend design system (đúng design)

`web/src/theme/tokens.ts` + `global.css` encode the exact tokens:

- **Fonts** (Google, from `colors_and_type.css`): display `Cormorant Garamond` (serif,
  wght 500, negative tracking), body `Inter`, mono `JetBrains Mono`.
- **Dark palette** (from `.dc.html` inline override): canvas `#121212`, surface-soft
  `#161618`, surface-card `#1c1c1e`, cream-strong `#2a2a2c`, dark-elevated `#242426`,
  hairline `#2f2f2f`, ink `#fff`, body/muted white alphas (.92/.74/.58/.42), primary
  `#FE2C55`, primary-active `#C71840`, success `#2DD284`, accent-teal `#25F4EE`,
  accent-amber `#FFB332`, error `#c64545`.
- **Chrome & components** per the structural map: 1200×774 window, 44px title bar,
  radial backdrop, keyframes `wzeq/wzspin/wzup/wzpulse/wzfade`, `.wz-win` shadow,
  buttons/cards/pills/switch/radio/segmented/dropdown specs, 44px screen padding,
  radius scale (pill 9999 / control 8 / card 12–13 / window 16).
- Assets: film-camera logo = inline SVG; scene/style placeholders = `hue`-based radial
  gradient (`bg(h)`) until a real image exists; real images served from `public/`.

State: a small store (`store.ts`) holds `view`, open tabs, selection, dropdown-open,
copied flags, and a per-project cache; everything durable lives server-side and is
fetched/mutated via `api.ts`.

---

## 7. Testing strategy (đúng logic, verified)

1. **Unit (node --test)**: keep all ported `shared/*.test.mjs`; add tests for
   `stickmanImages` (style composition + fallback), `styles.mjs`, `ctas.mjs`, `rules.mjs`.
   `npm test` must be green.
2. **Frontend build**: `vite build web` succeeds; typecheck clean.
3. **Component/logic tests**: caption→timecode mapping, status derivation, code gen,
   default-CTA invariant on the client where logic lives client-side.
4. **End-to-end dry smoke** (`TTS_DRY=1`, Composio stubbed to a placeholder image): drive
   Script → Tạo video → Timeline → render, assert an MP4 lands in `out/`. This proves the
   wiring (**đúng logic**) without paid keys.
5. **Design fidelity**: load the app in a browser (Chrome MCP / Playwright), screenshot
   each screen, compare against the mockup's layout, colors, fonts, labels.

---

## 8. Phasing

- **Phase 1 (launchable core):** vendor engine; theme + window chrome; Manager; Project
  3-step wizard with **real** stickman generation; Styles library (data-driven prompt);
  CTA library; **Automation incl. real background scheduling**; Settings (MiniMax +
  Composio); dry-mode; tests. → This is "ra mắt sản phẩm".
- **Phase 2 (deferred, out of scope):** TikTok publish API; extra polish.

---

## 9. Risks & mitigations

- **Paid keys unavailable in dev/CI** → `TTS_DRY=1` + Composio placeholder path make the
  full flow runnable and testable keyless; real keys only needed for real media.
- **Whisper/python dependency** → reference auto-provisions a venv; captions fall back to
  proportional timing (`captions.mjs`) if Whisper is unavailable, with a loud log.
- **Claude director dependency** (scene splitting shells out to `claude` CLI) → if absent,
  provide a deterministic fallback splitter (sentence-based, reuse `splitScenes`) so
  illustrate still works keyless.
- **Vendoring path churn** → do it mechanically, run `npm test` immediately after to catch
  broken imports before building anything new.
- **Scope** → strict stickman-only UI; non-stickman templates stay in the engine but are
  never surfaced.

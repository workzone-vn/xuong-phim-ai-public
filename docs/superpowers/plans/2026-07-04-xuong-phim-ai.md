# Xưởng Phim AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a self-contained web studio that turns a Vietnamese script into a narrated, AI-illustrated stickman video, matching the Claude Design mockup and driven by the real generation pipeline vendored from `wz-claude-video-pineline`.

**Architecture:** Vendor the proven engine (Remotion `Stickman` template + pure `shared/` logic + Express `server/`) into this repo, flatten `gui/*` → top-level `shared/`, `server/`, `web/`. Extend the backend with data-driven Styles/Characters, a CTA library, and Automation rules + a background scheduler. Build a brand-new React (Vite) frontend `web/` implementing the exact design tokens and all 5 screens + the 3-step Project wizard, wired to real endpoints. Runs keyless in `TTS_DRY=1` dry mode.

**Tech Stack:** Node 26, React 19, Remotion 4.0.454, Vite 6, Express 4, `@remotion/player`, MiniMax TTS, Composio (Gemini image), faster-whisper, node:test.

## Global Constraints

- Source of truth for logic: `/Users/n/Code/WZ/wz-claude-video-pineline/remotion-pipeline`. Copy, don't import cross-repo.
- Single npm package at repo root; ESM (`"type":"module"`).
- Design tokens (dark, exact): canvas `#121212`, surface-soft `#161618`, surface-card `#1c1c1e`, cream-strong `#2a2a2c`, dark-elevated `#242426`, hairline `#2f2f2f`, ink `#fff`, body `rgba(255,255,255,.74)`, muted `rgba(255,255,255,.58)`, muted-soft `rgba(255,255,255,.42)`, primary `#FE2C55`, primary-active `#C71840`, success `#2DD284`, accent-teal `#25F4EE`, accent-amber `#FFB332`, error `#c64545`.
- Fonts: display `"Cormorant Garamond"` serif wght 500 (never bold, negative tracking); body `Inter`; mono `JetBrains Mono`.
- Window: 1200×774, radius 16px, radial backdrop `radial-gradient(1300px 700px at 50% -14%,#1b1b1d,#050505)`, 44px title bar, `data-theme="dark"` always.
- All UI copy in Vietnamese, verbatim from the mockup (labels enumerated in the spec §4).
- App is stickman-only: every project has `template:"stickman"`.
- Default voice fixed: `Vietnamese_Serene_Man` (MiniMax). Keys: MiniMax (TTS) + Composio (`ak_…` + MCP URL, images).
- TDD for all backend libs; `npm test` must stay green. Frequent commits.

---

### Task 1: Vendor the engine and get tests green

**Files:**
- Create (copy from reference `remotion-pipeline/`): `src/**` (Root.tsx, brand/, templates/, components/, data/), `shared/**` (from `gui/shared/`), `server/**` (from `gui/server/`), `scripts/build-registry.mjs`, `scripts/gen-vo.mjs`, `scripts/render-all.mjs`, `remotion.config.ts`, `tsconfig.json`.
- Create: `package.json` (trimmed — drop electron/desktop/electron-builder; keep remotion, express, multer, react, @remotion/player, vite, @vitejs/plugin-react, typescript, @ffprobe-installer/ffprobe, agentation, concurrently).
- Modify: every `import` that referenced `../../gui/shared/` or `../shared/` → new relative path to top-level `shared/`; `server/lib/*` references to `../../../scripts` etc.
- Do NOT copy: `desktop/`, `release/`, `gui/web/` (we build our own `web/`), electron config.

**Interfaces:**
- Produces: working `shared/*.mjs` (captions, scenes, keywords, voices, aspect, sfx*), `server/lib/*.mjs` (tts, composio, stickmanImages, director, whisper, render, registry, scripts, settings, env, autoloop, audio, cover, thumb), `src/templates/Stickman.tsx` + components, `src/Root.tsx`. `npm test` runs `node --test shared/*.test.mjs server/lib/*.test.mjs`.

- [ ] **Step 1: Copy engine dirs** — copy the listed dirs/files. Enumerate reference tree first (`find remotion-pipeline -maxdepth 3 -type d`), then copy `src`, `gui/shared`→`shared`, `gui/server`→`server`, needed `scripts/*.mjs`, configs, `public/` skeleton (empty audio/images/music dirs with `.gitkeep`).
- [ ] **Step 2: Rewrite package.json** — set `name":"xuong-phim-ai"`, trim scripts to: `registry`, `studio`, `gen-vo`, `render`, `test`, `gui:server` (`node server/index.mjs`), `gui:web` (`vite --config web/vite.config.ts`), `gui` (concurrently), `dev` (=gui), `build:web` (`vite build --config web/vite.config.ts`). Remove electron deps/build block.
- [ ] **Step 3: Fix imports** — grep for `gui/shared`, `gui/server`, `../shared`, `desktop`, electron refs across `src/`, `server/`, `shared/`, `scripts/`; rewrite paths to the flattened layout. Delete any electron-only code paths in `render.mjs`/`env.mjs` (keep the plain-node branch).
- [ ] **Step 4: Install** — `npm install`. Expected: completes without electron.
- [ ] **Step 5: Run tests** — `npm test`. Expected: all ported `shared` + `server/lib` tests PASS. Fix broken import paths until green.
- [ ] **Step 6: Build registry + smoke** — `npm run registry` builds `src/data/scripts.json` from `scripts/*.json` (copy 1–2 stickman sample scripts `wz_tiktok_900.json` etc. as seed projects). Expected: no error.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "Vendor stickman engine (Remotion templates, shared logic, Express server)"`.

---

### Task 2: Make `buildScenePrompt` style-aware (data-driven character)

**Files:**
- Modify: `server/lib/stickmanImages.mjs`
- Test: `server/lib/stickmanImages.test.mjs`

**Interfaces:**
- Consumes: existing `STICKMAN_STYLE` constant, `generateImage`.
- Produces: `buildScenePrompt(scene, aspect, style?)` — `style` is `{context?:string, chars?:[{prompt}]}` or falsy; `composeStylePrompt(style)` → string. `genSceneImages`/`genOneSceneImage` accept optional `style` in their options object and thread it to `buildScenePrompt`.

- [ ] **Step 1: Write failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildScenePrompt, composeStylePrompt, STICKMAN_STYLE } from "./stickmanImages.mjs";

test("buildScenePrompt falls back to STICKMAN_STYLE when no style", () => {
  const out = buildScenePrompt({ prompt: "nhân vật ngồi gục" }, "9:16");
  assert.ok(out.includes(STICKMAN_STYLE.slice(0, 40)));
  assert.ok(out.includes("Scene: nhân vật ngồi gục"));
  assert.ok(/NO grid|NOT a grid/i.test(out));
});

test("composeStylePrompt uses context + character prompts", () => {
  const s = composeStylePrompt({ context: "hang lửa trại ấm áp", chars: [{ prompt: "gấu trúc mập" }, { prompt: "thỏ trắng" }] });
  assert.ok(s.includes("hang lửa trại ấm áp"));
  assert.ok(s.includes("gấu trúc mập"));
  assert.ok(s.includes("thỏ trắng"));
});

test("buildScenePrompt injects style over the constant", () => {
  const style = { context: "rừng xanh", chars: [{ prompt: "cáo cam" }] };
  const out = buildScenePrompt({ prompt: "chạy nhảy" }, "9:16", style);
  assert.ok(out.includes("cáo cam"));
  assert.ok(out.includes("rừng xanh"));
  assert.ok(out.includes("Scene: chạy nhảy"));
  assert.ok(!out.includes(STICKMAN_STYLE));   // style replaces the constant character block
});
```

- [ ] **Step 2: Run — expect FAIL** — `node --test server/lib/stickmanImages.test.mjs` (composeStylePrompt undefined).
- [ ] **Step 3: Implement**

```js
// Compose the character+style description block from a Style object.
// Mirrors the intent of STICKMAN_STYLE but data-driven. Pure.
export function composeStylePrompt(style) {
  if (!style) return STICKMAN_STYLE;
  const parts = [];
  const chars = Array.isArray(style.chars) ? style.chars.map(c => String(c?.prompt || "").trim()).filter(Boolean) : [];
  if (chars.length === 1) parts.push(`A single recurring cartoon character: ${chars[0]} Always the exact same character design in every image.`);
  else if (chars.length > 1) parts.push(`Recurring cartoon characters, always the exact same designs in every image: ${chars.map((c,i)=>`(${i+1}) ${c}`).join(" ")}`);
  const ctx = String(style.context || "").trim();
  if (ctx) parts.push(`Overall setting and art direction applied to every scene: ${ctx}`);
  const composed = parts.join(" ").replace(/\s+/g, " ").trim();
  return composed || STICKMAN_STYLE;
}
```

Then change `buildScenePrompt(scene, aspect)` → `buildScenePrompt(scene, aspect, style)` replacing the leading `${STICKMAN_STYLE}` with `${composeStylePrompt(style)}`. Add `style` to `genSceneImages`/`genOneSceneImage` option destructuring and pass it: `buildScenePrompt(scenes[i], aspect, style)`.

- [ ] **Step 4: Run — expect PASS**. Also run full `npm test` (fallback keeps old behavior).
- [ ] **Step 5: Commit** — `feat(images): data-driven style/character prompt composition`.

---

### Task 3: `styles.mjs` library (CRUD + seeds + resolve)

**Files:**
- Create: `server/lib/styles.mjs`, `data/` (gitkeep)
- Test: `server/lib/styles.test.mjs`

**Interfaces:**
- Produces: `listStyles(dir)`, `getStyle(dir,id)`, `createStyle(dir,{name})`, `updateStyle(dir,id,patch)`, `deleteStyle(dir,id)` (throws on builtin), `duplicateStyle(dir,id)`, `addChar(dir,id,{name})`, `updateChar(dir,id,cid,patch)`, `deleteChar(dir,id,cid)`, `seedStyles()` (pure → array), `resolveStyle(dir,id)` (→ style or default). Storage: `data/styles.json` array; auto-seeds on first read. IDs: `sty_<8hex>`, `ch_<8hex>` via a passed `idFn` (default random) so tests are deterministic.

- [ ] **Step 1: Write failing tests** — use a temp dir (`node:fs.mkdtempSync`), deterministic `idFn`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { listStyles, createStyle, updateStyle, deleteStyle, addChar, seedStyles } from "./styles.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sty-"));

test("seedStyles returns the 4 mockup styles, Sticky Man builtin", () => {
  const s = seedStyles();
  assert.equal(s.length, 4);
  assert.equal(s[0].name, "Sticky Man");
  assert.equal(s[0].builtin, true);
});
test("first listStyles auto-seeds", () => {
  const d = tmp();
  assert.equal(listStyles(d).length, 4);
  assert.ok(fs.existsSync(path.join(d, "styles.json")));
});
test("create + update + addChar", () => {
  const d = tmp(); let n = 0; const idFn = () => `id${n++}`;
  const st = createStyle(d, { name: "Test" }, idFn);
  assert.equal(st.name, "Test");
  updateStyle(d, st.id, { context: "abc" });
  assert.equal(listStyles(d).find(x=>x.id===st.id).context, "abc");
  const c = addChar(d, st.id, { name: "A" }, idFn);
  assert.equal(listStyles(d).find(x=>x.id===st.id).chars.length, 1);
});
test("deleteStyle refuses builtin", () => {
  const d = tmp();
  const builtin = listStyles(d).find(x=>x.builtin);
  assert.throws(() => deleteStyle(d, builtin.id), /builtin|mặc định|không thể/i);
});
```

- [ ] **Step 2: Run — expect FAIL**.
- [ ] **Step 3: Implement** `styles.mjs` — file-backed array with `readJson/writeJson` helpers, `seedStyles()` returning the 4 styles (Sticky Man `builtin:true` with `chars:[{name:"Nhân vật chính", prompt: <STICKMAN character sentence>}]`, plus 3D Character, Màu nước, Thú Vui Nhộn), auto-seed on empty. Each mutation re-reads, mutates, writes, returns the changed entity. `deleteStyle` throws if `builtin`.
- [ ] **Step 4: Run — expect PASS**; `npm test` green.
- [ ] **Step 5: Commit** — `feat(styles): style/character library lib`.

---

### Task 4: `ctas.mjs` library (CRUD + single-default invariant)

**Files:**
- Create: `server/lib/ctas.mjs`
- Test: `server/lib/ctas.test.mjs`

**Interfaces:**
- Produces: `listCtas(dir)`, `getCta(dir,id)`, `createCta(dir,patch,idFn?)`, `updateCta(dir,id,patch)`, `deleteCta(dir,id)`, `setDefault(dir,id)`, `defaultCta(dir)`, `seedCtas()`, `applyCtaToScript(script,cta)` (pure → new script with `cta_text/cta_subtext/cta_id`). Storage `data/ctas.json`. Exactly one `is_default:true`; deleting the default promotes the first remaining.

- [ ] **Step 1: Write failing tests**

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { listCtas, createCta, setDefault, deleteCta, defaultCta, applyCtaToScript } from "./ctas.mjs";
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "cta-"));

test("auto-seeds with exactly one default", () => {
  const d = tmp(); const l = listCtas(d);
  assert.equal(l.filter(c=>c.is_default).length, 1);
});
test("setDefault moves the flag", () => {
  const d = tmp(); let n=0; const c = createCta(d,{name:"X",main:"m"},()=>`c${n++}`);
  setDefault(d, c.id);
  assert.equal(defaultCta(d).id, c.id);
  assert.equal(listCtas(d).filter(x=>x.is_default).length, 1);
});
test("deleting default promotes another", () => {
  const d = tmp(); const def = defaultCta(d);
  deleteCta(d, def.id);
  assert.equal(listCtas(d).filter(x=>x.is_default).length, 1);
});
test("applyCtaToScript maps fields", () => {
  const s = applyCtaToScript({ id:"x" }, { id:"c1", main:"workzone.ai.vn", sub:"sub" });
  assert.equal(s.cta_text, "workzone.ai.vn");
  assert.equal(s.cta_subtext, "sub"); assert.equal(s.cta_id, "c1");
});
```

- [ ] **Step 2: Run — expect FAIL**.
- [ ] **Step 3: Implement** `ctas.mjs`. `seedCtas()` → `[{id:"cta_default",name:"Mặc định",main:"workzone.ai.vn",sub:"",is_default:true,voice_path:null,voice_dur:0}, {id:"cta_tiktok",name:"CTA nhắn Tiktok",...,is_default:false}]`.
- [ ] **Step 4: Run — expect PASS**; `npm test` green.
- [ ] **Step 5: Commit** — `feat(cta): CTA library lib`.

---

### Task 5: `rules.mjs` + `scheduler.mjs` (automation + background scheduling)

**Files:**
- Create: `server/lib/rules.mjs`, `server/lib/scheduler.mjs`
- Test: `server/lib/rules.test.mjs`, `server/lib/scheduler.test.mjs`

**Interfaces:**
- `rules.mjs`: `listRules(dir)`, `createRule(dir,patch,idFn?)`, `updateRule(dir,id,patch)`, `deleteRule(dir,id)`, `toggleRule(dir,id)`, `seedRules()`, pure `nextRun(rule, nowMs)` → ISO string (`nowMs + every_hours*3600e3`), pure `dueRules(rules, nowMs)` → rules where `enabled && Date.parse(next_run) <= nowMs`.
- `scheduler.mjs`: `tick({rules, nowMs, runRule})` pure-ish → `{ran:[ids], rules:updated}` (advances `next_run` for each due rule, calls `runRule(rule)`); `startScheduler({dir, intervalMs, runRule, nowFn})` → returns `stop()`.

- [ ] **Step 1: Write failing tests** (rules) — deterministic clock:

```js
import { test } from "node:test"; import assert from "node:assert/strict";
import { nextRun, dueRules, seedRules } from "./rules.mjs";
test("nextRun adds every_hours", () => {
  const iso = nextRun({ every_hours: 2 }, 0);
  assert.equal(Date.parse(iso), 2*3600e3);
});
test("dueRules picks enabled + past next_run", () => {
  const rules = [
    { id:"a", enabled:true, next_run:new Date(1000).toISOString() },
    { id:"b", enabled:false, next_run:new Date(0).toISOString() },
    { id:"c", enabled:true, next_run:new Date(5000).toISOString() },
  ];
  assert.deepEqual(dueRules(rules, 2000).map(r=>r.id), ["a"]);
});
```

  (scheduler) —

```js
import { test } from "node:test"; import assert from "node:assert/strict";
import { tick } from "./scheduler.mjs";
test("tick runs due rules and advances next_run", () => {
  const ran = [];
  const rules = [{ id:"a", enabled:true, every_hours:1, next_run:new Date(0).toISOString() }];
  const out = tick({ rules, nowMs: 10, runRule: r => ran.push(r.id) });
  assert.deepEqual(ran, ["a"]);
  assert.equal(Date.parse(out.rules[0].next_run), 10 + 3600e3);
});
```

- [ ] **Step 2: Run — expect FAIL**.
- [ ] **Step 3: Implement** both. `seedRules()` → the two mockup rules (`Tin công nghệ AI` enabled 1h, `Mẹo nấu ăn` disabled 6h). `startScheduler` uses `setInterval`; guard against overlap with `jobstate`/busy check; `runRule` injected (wired to `runRule` from routes in Task 6).
- [ ] **Step 4: Run — expect PASS**; `npm test` green.
- [ ] **Step 5: Commit** — `feat(auto): rules + background scheduler libs`.

---

### Task 6: Server routes + project↔style wiring + scheduler boot

**Files:**
- Modify: `server/index.mjs`
- Test: `server/lib/routes.smoke.test.mjs` (supertest-free: import the express app, use `app.request` via node:http on an ephemeral port, or export pure route handlers). Simplest: export `createApp(deps)` and hit it with `fetch` against `listen(0)`.

**Interfaces:**
- Consumes: styles/ctas/rules/scheduler libs, existing script + tts + illustrate + render handlers.
- Produces routes: `GET/POST /api/styles`, `GET/PUT/DELETE /api/styles/:id`, `POST /api/styles/:id/duplicate`, `POST /api/styles/:id/chars`, `PUT/DELETE /api/styles/:id/chars/:cid`, `POST /api/styles/:id/preview-image`, `POST /api/styles/:id/chars/:cid/preview-image`; `GET/POST /api/ctas`, `PUT/DELETE /api/ctas/:id`, `PUT /api/ctas/:id/default`, `POST /api/ctas/:id/voice`; `GET/POST /api/rules`, `PUT/DELETE /api/rules/:id`, `POST /api/rules/:id/toggle`, `POST /api/rules/:id/run`. Modify `illustrate` to resolve `script.style_id` → `resolveStyle` → pass `style` into `genSceneImages`. Boot `startScheduler` in `listen` (skip when `NODE_ENV==='test'`).

- [ ] **Step 1: Write failing smoke test** — start app on port 0, `POST /api/styles` then `GET /api/styles` returns the created style; `PUT /api/ctas/:id/default` makes it default; `POST /api/rules` + `GET` roundtrip.
- [ ] **Step 2: Run — expect FAIL**.
- [ ] **Step 3: Implement routes** — thin handlers delegating to the libs (dir = `data/`). For `preview-image`/`voice`, reuse `generateImage`/`genVO` with composed prompt/text; return `{ok, image|voice_path, dur?}`. Wire `illustrate` style resolution. Add scheduler boot.
- [ ] **Step 4: Run — expect PASS**; `npm test` green.
- [ ] **Step 5: Commit** — `feat(server): styles/cta/rules routes, style-aware illustrate, scheduler boot`.

---

### Task 7: Frontend scaffold — theme, window chrome, store, Manager screen

**Files:**
- Create: `web/index.html`, `web/vite.config.ts`, `web/src/main.tsx`, `web/src/App.tsx`, `web/src/theme/tokens.ts`, `web/src/theme/global.css`, `web/src/api.ts`, `web/src/store.ts`, `web/src/components/Window.tsx`, `web/src/components/{Button,Icon,Pill}.tsx`, `web/src/lib/format.ts` (code gen, status label, hue bg), `web/src/screens/Manager.tsx`.
- Test: `web/src/lib/format.test.ts` (vitest) — code gen alphabet, status derivation, `bg(hue)`.

**Interfaces:**
- Produces: `theme/tokens.ts` exporting the exact `--wz-*` values + font stacks; `Window` chrome (title bar, traffic lights, logo SVG, wordmark, settings gear, backdrop); `api.ts` with `listScripts/getScript/createScript/updateScript/deleteScript/duplicateScript/listStyles/…`; `store.ts` (zustand or a small context) holding `view`, `openTabs`, `activeTab`, `openDrop`, selection. `Manager` renders project cards from `GET /api/scripts` (or `/api/projects`).

- [ ] **Step 1: vite config + html** — `web/vite.config.ts` with `@vitejs/plugin-react`, root `web`, `server.proxy['/api']='http://localhost:7777'`, dev port 5173. `index.html` loads Google Fonts (Cormorant Garamond 500 / Inter 400,500,600 / JetBrains Mono 400,500) + `main.tsx`.
- [ ] **Step 2: theme** — `tokens.ts` (all tokens as JS consts + a `cssVars` string) and `global.css` (`:root[data-theme=dark]` vars, keyframes `wzeq/wzspin/wzup/wzpulse/wzfade`, scrollbar, `.wz-win` shadow, base body). Set `data-theme="dark"` on `<html>`.
- [ ] **Step 3: format lib + failing test** — `genCode()` → `WZ-` + 4 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`; `statusLabel(script)`; `bg(hue)` radial gradient string. Write vitest test; run — expect FAIL; implement; PASS. (Add `vitest` devDep + `test:web` script.)
- [ ] **Step 4: Window + Manager** — build `Window` chrome exactly (44px bar, 3 dots `#e0685c/#e6b23e/#57b56b`, 26px gradient logo w/ film-camera SVG, wordmark serif 16px, gear). `Manager`: sticky header (eyebrow/H1 serif 34px/subtitle + 4 buttons), responsive card grid (88px cards: thumb, title 2-line clamp, status pill+dot, mono format badge, mono code, ⋯ menu Nhân bản/Xoá, amber auto badge). Wire open→new tab (store), duplicate/delete→api.
- [ ] **Step 5: Run dev** — `npm run gui`; load `:5173`; Manager renders seeded projects. Screenshot vs mockup.
- [ ] **Step 6: Commit** — `feat(web): scaffold, theme, window chrome, Manager screen`.

---

### Task 8: Styles screen

**Files:**
- Create: `web/src/screens/Styles.tsx`, `web/src/components/{InlineInput,SwatchImg,Spinner}.tsx`
- Modify: `web/src/api.ts` (style endpoints), `web/src/App.tsx` (route)

**Interfaces:**
- Consumes: `/api/styles*` endpoints. Produces the Styles screen matching §4.2.

- [ ] **Step 1: Build screen** — back button→Manager, H1 "Style ảnh" serif, subtitle, "Style mới". Style cards: 40px swatch (initial letter or img, spinner when generating), inline name input (dashed→solid primary focus), "{n} nhân vật", "Tạo ảnh" (sparkle) → `preview-image`, delete (disabled/hidden for builtin). "Bối cảnh chung" textarea (debounced PUT). Characters list: 56px swatch, name input, prompt textarea, per-char "Tạo ảnh" + delete. "Thêm nhân vật" dashed button.
- [ ] **Step 2: Wire persistence** — debounced `updateStyle`/`updateChar`; optimistic UI; `genImg` shows spinner then swaps swatch to returned image.
- [ ] **Step 3: Run dev** — create a style, add char, edit prompt, reload → persists. Screenshot vs mockup.
- [ ] **Step 4: Commit** — `feat(web): Styles screen`.

---

### Task 9: CTA screen

**Files:**
- Create: `web/src/screens/Cta.tsx`, `web/src/components/{Radio}.tsx`
- Modify: `web/src/api.ts`, `App.tsx`

- [ ] **Step 1: Build screen** — back, H1 "Thư viện CTA", "CTA mới"; 2-col cards: default radio + "Mặc định" (→ `PUT /:id/default`), voice tag pill ("có giọng · Ns" green / "chưa có giọng" muted), Tên/CTA chính/CTA phụ inputs (debounced PUT), "Tạo giọng đọc" (mic) → `POST /:id/voice`, "Xoá".
- [ ] **Step 2: Run dev** — set default, edit, generate voice (dry mode → silent), reload persists. Screenshot.
- [ ] **Step 3: Commit** — `feat(web): CTA screen`.

---

### Task 10: Automation screen

**Files:**
- Create: `web/src/screens/Automation.tsx`, `web/src/components/{Switch,SourceChip}.tsx`
- Modify: `web/src/api.ts`, `App.tsx`

- [ ] **Step 1: Build screen** — back, H1 "Tự động hoá", "Lịch mới"; rule cards (sun-icon badge green when enabled, name, meta line "Mỗi {every} · {platform} · {styleName} · {n} nguồn", on/off Switch → toggle, source chips, status "Đang chạy"/"Tạm dừng", "Lần tới: {next}", "Chạy ngay" → `POST /:id/run`). Below: "Nháp tạo tự động ({n})" list of auto drafts (thumb, title, code·updated, amber "Nháp" pill, chevron → open).
- [ ] **Step 2: Wire** — "Chạy ngay" creates a draft then refreshes drafts list; toggling persists; a rule editor (inline or modal) to set name/sources/every/platform/format/style.
- [ ] **Step 3: Run dev** — create rule, run it → a draft appears in Manager with auto badge. Screenshot.
- [ ] **Step 4: Commit** — `feat(web): Automation screen + rule run`.

---

### Task 11: Project wizard — chrome + Step 0 (Kịch bản) + generation orchestration

**Files:**
- Create: `web/src/screens/Project.tsx` (tab strip, step rail, footer, overlay host), `web/src/screens/project/StepScript.tsx`, `web/src/components/{Dropdown,GeneratingOverlay}.tsx`, `web/src/lib/gen.ts` (orchestration + SSE helper).
- Modify: `web/src/api.ts` (tts/illustrate/spokenize/fetch-url SSE), `App.tsx`

**Interfaces:**
- Consumes: `/api/scripts/:id` (save), `/api/scripts/:id/tts` (SSE), `/api/scripts/:id/illustrate` (SSE), `/api/spokenize`, `/api/revise-script`, style + cta lists.
- Produces: `runGeneration(projectId, {onStage, onPct})` → sequences save→tts→illustrate, resolving when `hasVoice` + scenes exist.

- [ ] **Step 1: Project chrome** — tab strip (grid→Manager button, tabs with dot/title/code/close, + new), 3-step rail (Kịch bản/Timeline/Xem trước; steps 1–2 lock icon until hasVoice; connectors), footer Back/Next with dynamic labels, "ID {code}" mono.
- [ ] **Step 2: Step 0 UI** — Tên video input; URL row + "Lấy nội dung"; script textarea; "Tối ưu hoá nội dung" + platform label + "{n} từ · ~{est}"; right config card: Định dạng dropdown (Dọc 9:16 / Ngang 16:9), Nền tảng (TikTok/YouTube), Style ảnh dropdown (from styles + "Quản lý"→Styles), CTA select (from ctas + "Quản lý"→CTA). Single `openDrop` state.
- [ ] **Step 3: Generation orchestration** — Next="Tạo video": if no key → open Settings; else show `GeneratingOverlay`, call `runGeneration` (save script+voiceover → `tts` SSE "Đang tạo giọng đọc…" → `illustrate` SSE "Đang vẽ ảnh & căn timeline…"), then set hasVoice + goto Step 1. Real SSE progress → overlay bar.
- [ ] **Step 4: Run dev (dry mode)** — `TTS_DRY=1 npm run gui`; enter script, Tạo video → overlay runs real endpoints → lands on Step 1 with scenes. Screenshot Step 0.
- [ ] **Step 5: Commit** — `feat(web): Project chrome + Kịch bản step + real generation`.

---

### Task 12: Project wizard — Step 1 (Timeline)

**Files:**
- Create: `web/src/screens/project/StepTimeline.tsx`, `web/src/components/{AudioBar,SceneCard,Lightbox}.tsx`
- Modify: `web/src/api.ts` (scene-image, gen-scene-images SSE)

- [ ] **Step 1: Locked state** — lock icon + "Chưa có giọng đọc" + "Về bước Kịch bản".
- [ ] **Step 2: Ready state** — header + sub-line (style name), AudioBar (real VO `<audio>`, 22-bar equalizer animating when playing, duration label). Selection bar ("Đã chọn n", Chọn tất cả, Bỏ chọn, "Tạo lại ảnh hàng loạt"→`gen-scene-images?indices`). Scene board grid (cols by format), scene cards (real image or hue placeholder, num badge, checkbox, timecode from captions, regen→`scene-image`, spinner when generating, 3-line narration). Endcard tile (CTA main/sub).
- [ ] **Step 3: Lightbox** — enlarged frame + "SC n · tc", narration, "Prompt ảnh", "Đổi ảnh khác"→regen.
- [ ] **Step 4: Run dev** — timeline shows generated scenes; regen one; bulk-regen selected. Screenshot.
- [ ] **Step 5: Commit** — `feat(web): Timeline step`.

---

### Task 13: Project wizard — Step 2 (Xem trước + render + export)

**Files:**
- Create: `web/src/screens/project/StepPreview.tsx`, `web/src/player/PlayerComposition.tsx` (adapt reference), `web/src/components/{RenderBar,SocialCard}.tsx`
- Modify: `web/src/api.ts` (render SSE, social), `vite.config.ts` (Remotion/react aliases if needed)

- [ ] **Step 1: Preview** — `@remotion/player` rendering the `Stickman` composition with `propsForScript(script)` (voPath, captions, scenes, cta*), matching the reference's `PlayerComposition`. Player sized per format; play/pause; caption/time overlay.
- [ ] **Step 2: Export panel** — summary rows (Định dạng/Thời lượng/Cảnh·Style·CTA), Chất lượng segmented (1080/2K/4K), "Ghép & xuất video"→`GET /render` SSE → "Đang dựng… n%" → success card + "Tải video" (download `out/<id>.mp4`) + "Chia sẻ".
- [ ] **Step 3: AI gợi ý đăng bài** — TikTok/YouTube segmented; cover (hue or generated) + copyable caption/hashtags via `/api/.../social` (or client fallback per mockup: title + "👀 Lưu lại ngay nha!" + de-accented hashtags for TikTok; title + first sentence + "#shorts" for YouTube).
- [ ] **Step 4: Run dev (dry mode)** — preview plays; render produces an MP4 in `out/`. Screenshot.
- [ ] **Step 5: Commit** — `feat(web): Preview + render + export + social suggestions`.

---

### Task 14: Settings modal

**Files:**
- Create: `web/src/components/Settings.tsx`
- Modify: `web/src/api.ts` (`GET/PUT /api/keys`), `App.tsx` (mount modal)

- [ ] **Step 1: Build modal** — 440px card, H2 "Cài đặt", close ×; **MiniMax API Key** (password, mono), **Composio API Key** + **Composio MCP URL** fields; fixed voice info card "Giọng đọc — Vietnamese Serene Man — MiniMax" / "Cố định theo MiniMax · không đổi được"; note about local storage; "Lưu & đóng"→`PUT /api/keys`.
- [ ] **Step 2: Gate generation** — "Tạo video" checks keys present (from `GET /api/keys` masked) else opens Settings.
- [ ] **Step 3: Run dev** — save keys → persists to `.env`; reopen shows masked. Screenshot.
- [ ] **Step 4: Commit** — `feat(web): Settings modal (MiniMax + Composio keys)`.

---

### Task 15: End-to-end verification + design fidelity

**Files:**
- Create: `server/lib/e2e.smoke.test.mjs` (or a `scripts/smoke.mjs`), `tasks/todo.md` review section.

- [ ] **Step 1: Backend e2e dry smoke** — with `TTS_DRY=1` and Composio stubbed to write a placeholder PNG (env `COMPOSIO_FAKE=1` branch in `composio.mjs` returning a bundled placeholder), script: create project → tts → illustrate → render; assert `out/<id>.mp4` exists and is >0 bytes. Run: `TTS_DRY=1 COMPOSIO_FAKE=1 node scripts/smoke.mjs`. (Add the `COMPOSIO_FAKE` branch as a tiny, test-only path.)
- [ ] **Step 2: Full test run** — `npm test` (node libs) + `npm run test:web` (vitest) both green. `npm run build:web` succeeds.
- [ ] **Step 3: Design fidelity pass** — launch `npm run gui`, drive each screen in Chrome (MCP), screenshot Manager/Styles/CTA/Automation/Project(3 steps)/Settings; compare colors/fonts/labels/layout to the mockup; fix visual drift.
- [ ] **Step 4: Write review** — append results + screenshots refs to `tasks/todo.md`; note any deferred items.
- [ ] **Step 5: Commit** — `test: e2e dry smoke + design fidelity pass; docs: review`.

---

## Self-Review

**Spec coverage:** Manager (T7), Styles+characters+data-driven prompt (T2,T3,T8), CTA (T4,T9), Automation+scheduling (T5,T6,T10), Project 3-step wizard with real gen (T11–T13), Settings MiniMax+Composio (T14), vendor engine/real logic (T1), tests+dry mode+fidelity (T15). Design tokens/fonts/chrome (T7 Global Constraints). All spec §§ mapped.

**Placeholder scan:** Backend lib tasks contain real test + impl code. Frontend tasks specify files, exact labels, endpoints, and acceptance per step (component bodies are large UI and are built against the enumerated design map in spec §4/§6 — not placeholders but bounded, testable deliverables verified by screenshot + persistence checks).

**Type consistency:** `buildScenePrompt(scene,aspect,style)` / `composeStylePrompt(style)` consistent T2↔T6. `resolveStyle`/`genSceneImages(style)` consistent T3↔T6. `is_default`/`setDefault`/`defaultCta` consistent T4↔T9. `nextRun`/`dueRules`/`tick` consistent T5↔T6↔T10. `runGeneration` T11. Data files `data/{styles,ctas,rules}.json` consistent throughout.

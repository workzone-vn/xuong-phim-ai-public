import test from "node:test";
import assert from "node:assert/strict";
import { computeNextRun, createScheduler } from "./autoloop-scheduler.mjs";

const HOUR = 3600 * 1000;

test("computeNextRun: null lastRun → now + interval", () => {
  const now = Date.parse("2026-06-21T10:00:00.000Z");
  assert.equal(computeNextRun(null, 12, now), new Date(now + 12 * HOUR).toISOString());
});

test("computeNextRun: future-ish lastRun → lastRun + interval", () => {
  const now = Date.parse("2026-06-21T10:00:00.000Z");
  const last = "2026-06-21T06:00:00.000Z";
  assert.equal(computeNextRun(last, 12, now), new Date(Date.parse(last) + 12 * HOUR).toISOString());
});

test("computeNextRun: overdue lastRun → now", () => {
  const now = Date.parse("2026-06-21T10:00:00.000Z");
  const last = "2026-06-20T00:00:00.000Z"; // > 12h ago
  assert.equal(computeNextRun(last, 12, now), new Date(now).toISOString());
});

function harness({ enabled = true, busy = false, pending = true } = {}) {
  const calls = [];
  let settings = { auto_loop: { enabled, interval_hours: 12, last_run_at: null, next_run_at: null } };
  const sch = createScheduler({
    getSettings: () => settings,
    saveSettings: (patch) => { settings = { ...settings, ...patch, auto_loop: { ...settings.auto_loop, ...(patch.auto_loop || {}) } }; return settings; },
    runOnce: async () => { calls.push("run"); return pending ? { ok: true } : { skipped: true }; },
    isBusy: () => busy,
    log: () => {},
  });
  return { sch, calls, getSettings: () => settings };
}

test("tick: disabled → does not run", async () => {
  const h = harness({ enabled: false });
  assert.equal(await h.sch.tick(), "disabled");
  assert.deepEqual(h.calls, []);
});

test("tick: busy → skips", async () => {
  const h = harness({ busy: true });
  assert.equal(await h.sch.tick(), "busy");
  assert.deepEqual(h.calls, []);
});

test("tick: enabled+idle → runs and updates last_run_at/next_run_at", async () => {
  const h = harness();
  assert.equal(await h.sch.tick(), "ran");
  assert.deepEqual(h.calls, ["run"]);
  assert.ok(h.getSettings().auto_loop.last_run_at);
  assert.ok(h.getSettings().auto_loop.next_run_at);
});

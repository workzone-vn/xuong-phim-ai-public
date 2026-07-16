const HOUR = 3600 * 1000;
const MAX_TIMEOUT = 6 * HOUR; // re-arm cap to avoid setTimeout overflow / long drift

export function computeNextRun(lastRunAtISO, intervalHours, nowMs) {
  const interval = Math.max(1, Number(intervalHours) || 12) * HOUR;
  if (!lastRunAtISO) return new Date(nowMs + interval).toISOString();
  const due = Date.parse(lastRunAtISO) + interval;
  return new Date(Math.max(nowMs, due)).toISOString();
}

export function createScheduler({ getSettings, saveSettings, runOnce, isBusy, log = () => {} }) {
  let timer = null;

  async function tick() {
    const al = getSettings().auto_loop || {};
    if (!al.enabled) { schedule(); return "disabled"; }
    if (isBusy()) { log("[autoloop] bận, bỏ qua tick"); schedule(); return "busy"; }
    const now = Date.now();
    const last_run_at = new Date(now).toISOString();
    saveSettings({ auto_loop: { ...getSettings().auto_loop, last_run_at } });
    let result = "ran";
    try {
      const r = await runOnce();
      if (r && r.skipped) result = "empty";
    } catch (e) {
      log(`[autoloop] runOnce lỗi: ${e.message}`);
    }
    saveSettings({ auto_loop: { ...getSettings().auto_loop, next_run_at: computeNextRun(last_run_at, getSettings().auto_loop.interval_hours, Date.now()) } });
    schedule();
    return result;
  }

  function schedule() {
    if (timer) { clearTimeout(timer); timer = null; }
    const al = getSettings().auto_loop || {};
    if (!al.enabled) return;
    const next = al.next_run_at || computeNextRun(al.last_run_at, al.interval_hours, Date.now());
    if (!al.next_run_at) saveSettings({ auto_loop: { ...al, next_run_at: next } });
    const delay = Math.min(MAX_TIMEOUT, Math.max(0, Date.parse(next) - Date.now()));
    timer = setTimeout(() => { if (Date.parse(next) - Date.now() > 1000) schedule(); else tick(); }, delay);
    if (timer.unref) timer.unref();
  }

  function start() {
    const al = getSettings().auto_loop || {};
    if (al.enabled) saveSettings({ auto_loop: { ...al, next_run_at: computeNextRun(al.last_run_at, al.interval_hours, Date.now()) } });
    schedule();
  }

  function restart() { schedule(); }

  return { start, restart, tick };
}

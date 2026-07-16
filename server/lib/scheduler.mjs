import { dueRules, nextRun } from "./rules.mjs";

// Pure tick: chạy mọi luật đến hạn, đẩy next_run của chúng lên mốc kế tiếp.
// Trả { ran:[ids], rules:updated } — không đụng đĩa (caller lo ghi).
export function tick({ rules, nowMs, runRule }) {
  const due = dueRules(rules, nowMs);
  const ranIds = [];
  for (const r of due) {
    try { runRule(r); ranIds.push(r.id); } catch { /* non-fatal, đợi tick sau */ }
  }
  const updated = rules.map((r) =>
    ranIds.includes(r.id) ? { ...r, last_run: new Date(nowMs).toISOString(), next_run: nextRun(r, nowMs) } : r
  );
  return { ran: ranIds, rules: updated };
}

// Vòng lặp thực: đọc luật từ đĩa mỗi khoảng, chạy tick, ghi lại.
// runRuleAsync(rule) tự lo tạo nháp + cập nhật đĩa (server truyền vào).
export function startScheduler({ listRules, runRuleAsync, isBusy = () => false, intervalMs = 60_000, nowFn = Date.now, log = () => {} }) {
  let timer = null;
  async function loop() {
    if (isBusy()) return;
    const now = nowFn();
    const rules = listRules();
    const due = dueRules(rules, now);
    for (const r of due) {
      try { await runRuleAsync(r); log(`[scheduler] ran ${r.id}`); }
      catch (e) { log(`[scheduler] ${r.id} lỗi: ${e.message}`); }
    }
  }
  function start() { if (!timer) { timer = setInterval(loop, intervalMs); if (timer.unref) timer.unref(); } }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  return { start, stop, loop };
}

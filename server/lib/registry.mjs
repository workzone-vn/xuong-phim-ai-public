import { spawnSync } from "node:child_process";
import path from "node:path";
import { PIPELINE_ROOT } from "./env.mjs";

export function buildRegistry() {
  // process.execPath + ELECTRON_RUN_AS_NODE=1: chạy được cả trong app đóng gói (không có `node` hệ thống).
  const r = spawnSync(process.execPath, [path.join("scripts", "build-registry.mjs")],
    { cwd: PIPELINE_ROOT, encoding: "utf8", env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
  if (r.error) throw new Error(`build-registry không chạy được: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`build-registry thất bại: ${r.stderr || r.stdout}`);
  return r.stdout;
}

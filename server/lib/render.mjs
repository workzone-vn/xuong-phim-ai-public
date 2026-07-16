import { spawn } from "node:child_process";
import path from "node:path";
import { remotionSpawnArgs } from "./env.mjs";

// onProgress(line:string). Resolve { outRel } khi xong, reject Error khi fail.
// signal (AbortSignal, tuỳ chọn): abort → kill tiến trình render và reject Error{canceled:true}.
export function renderVideo(id, onProgress = () => {}, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(Object.assign(new Error("Đã huỷ render"), { canceled: true }));
    const compositionId = id.replace(/_/g, "-");
    const outRel = path.join("out", `${id}.mp4`);
    const { cmd, args, options } = remotionSpawnArgs(["render", compositionId, outRel]);
    const proc = spawn(cmd, args, { ...options, signal });
    let tail = "", settled = false;
    const finish = (fn) => (v) => { if (!settled) { settled = true; fn(v); } };
    const ok = finish(resolve), fail = finish(reject);
    const canceled = () => Object.assign(new Error("Đã huỷ render"), { canceled: true });
    const handle = (buf) => {
      const s = buf.toString();
      tail = (tail + s).slice(-2000);
      s.split(/\r?\n/).forEach((line) => line.trim() && onProgress(line.trim()));
    };
    proc.stdout.on("data", handle);
    proc.stderr.on("data", handle);
    proc.on("error", (err) => fail(signal?.aborted ? canceled() : err));
    proc.on("close", (code) => {
      if (signal?.aborted) return fail(canceled());
      if (code === 0) ok({ outRel });
      else fail(new Error(`Render thất bại (exit ${code}). ${tail.slice(-400)}`));
    });
  });
}

// Logic thuần tính các frame phát SFX chuyển cảnh. Không phụ thuộc Remotion/DOM.
export const SFX_MODES = ["off", "every", "scene", "sparse", "key", "auto"];
// "sparse": whoosh thưa — cách nhau tối thiểu SPARSE_GAP_SEC giây dù cảnh đổi nhiều.
export const SPARSE_GAP_SEC = 4;

function sceneChanged(specs, i) {
  if (i === 0) return true;
  const a = specs[i] || {};
  const b = specs[i - 1] || {};
  return a.motif !== b.motif || a.accent !== b.accent;
}

// captions: [{ t: [start,end] }]; sceneSpecs: [{ motif?, accent? }] | undefined.
// beats: caption-index nào Claude chọn để gắn SFX (chỉ dùng cho mode "auto").
// Trả mảng frame (số nguyên, tăng dần, không trùng) để phát whoosh. KHÔNG gồm impact CTA.
export function transitionFrames(captions, sceneSpecs, mode, fps, beats) {
  if (!Array.isArray(captions) || captions.length === 0 || mode === "off") return [];
  let idxs;
  if (mode === "key") {
    idxs = [0];
  } else if (mode === "auto") {
    // Claude đã chọn điểm nhấn → dùng. CHƯA chọn (hoặc rỗng/không hợp lệ) → fallback
    // "sparse" để vẫn có SFX rải đều khắp video, thay vì chỉ 1 tiếng ở đầu.
    // "Claude dựng tất cả" sẽ tính sfx_beats để tinh chỉnh lại sau.
    const valid = Array.isArray(beats) ? beats.filter((i) => Number.isInteger(i) && i >= 0 && i < captions.length) : [];
    if (valid.length) idxs = valid;
    else return transitionFrames(captions, sceneSpecs, "sparse", fps, null);
  } else if (mode === "scene" && Array.isArray(sceneSpecs) && sceneSpecs.length) {
    idxs = captions.map((_, i) => i).filter((i) => sceneChanged(sceneSpecs, i));
  } else {
    idxs = captions.map((_, i) => i); // "every" hoặc "scene" thiếu sceneSpecs
  }
  let frames = Array.from(new Set(
    idxs.map((i) => Math.round((captions[i]?.t?.[0] ?? 0) * fps)).filter((f) => Number.isFinite(f) && f >= 0)
  )).sort((a, b) => a - b);
  // "sparse": giữ khoảng cách tối thiểu giữa các whoosh để đỡ dày.
  if (mode === "sparse") {
    const minGap = Math.round(fps * SPARSE_GAP_SEC);
    const out = [];
    let last = -Infinity;
    for (const f of frames) { if (f - last >= minGap) { out.push(f); last = f; } }
    frames = out;
  }
  return frames;
}

// Khoảng caption (0-based, bao gồm 2 đầu) mà mỗi cảnh phủ. Gán mỗi caption vào cảnh
// bắt đầu NGAY TRƯỚC nó (bucketing theo thời điểm bắt đầu của cảnh): luôn chia sạch,
// phủ hết, bền cả khi timeline lệch với scene. Cảnh không map được → null.
export function sceneCaptionRanges(scenes, captions) {
  const arr = Array.isArray(scenes) ? scenes : [];
  const caps = Array.isArray(captions) ? captions : [];
  const starts = arr.map((s) => (Array.isArray(s?.t) ? s.t[0] : null));
  return arr.map((s) => {
    if (!Array.isArray(s?.t) || !caps.length) return null;
    const start = s.t[0];
    let next = Infinity; // thời điểm bắt đầu của cảnh KẾ TIẾP
    for (const st of starts) { if (st != null && st > start + 1e-6 && st < next) next = st; }
    const idxs = [];
    caps.forEach((c, i) => {
      if (!Array.isArray(c?.t)) return;
      const cs = c.t[0];
      if (cs >= start - 1e-6 && cs < next - 1e-6) idxs.push(i);
    });
    if (!idxs.length) return null;
    return { from: idxs[0], to: idxs[idxs.length - 1] };
  });
}

// Chia timeline scene sang frame, phủ vùng thân [0, bodyFrames].
// Nếu mọi scene có t (giây) -> dùng t (clamp vào body). Nếu không -> chia đều.
export function sceneWindows(scenes, bodyFrames, fps) {
  const arr = Array.isArray(scenes) ? scenes : [];
  const n = arr.length;
  if (n === 0) return [];
  const hasT = arr.every(
    (s) => Array.isArray(s?.t) && s.t.length === 2 && Number.isFinite(s.t[0]) && Number.isFinite(s.t[1])
  );
  if (hasT) {
    const raw = arr.map((s) => ({
      startFrame: Math.min(bodyFrames, Math.max(0, Math.round(s.t[0] * fps))),
      endFrame: Math.min(bodyFrames, Math.max(0, Math.round(s.t[1] * fps))),
    }));
    // Không để "lỗ hổng" nền trống: mỗi cảnh kéo dài ít nhất tới lúc cảnh kế bắt đầu,
    // cảnh cuối phủ hết vùng thân (tới end-card). Overlap sẵn có (crossfade) được giữ
    // nguyên vì chỉ mở rộng bằng Math.max. Sửa bug: đoạn cuối video không có ảnh khi
    // cảnh cuối kết thúc trước end-card (vd caption CTA nằm sau cảnh cuối).
    return raw.map((w, i) => ({
      startFrame: w.startFrame,
      endFrame: i === raw.length - 1 ? bodyFrames : Math.max(w.endFrame, raw[i + 1].startFrame),
    }));
  }
  return arr.map((_, i) => ({
    startFrame: Math.round((i * bodyFrames) / n),
    endFrame: Math.round(((i + 1) * bodyFrames) / n),
  }));
}

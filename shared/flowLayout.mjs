// Pure layout math for the "spatial_flow" template — du hành giữa các trạm như
// bay giữa các hành tinh. Tách khỏi React để test được bằng node --test.

// Bảng màu accent xoay vòng cho các trạm (khớp brand tokens).
export const FLOW_ACCENTS = ["#29c5ff", "#ffe6a8", "#a880ff", "#5dd17b", "#ffaa6c"];

const ACCENT_NAMES = {
  cyan: "#29c5ff",
  gold: "#ffe6a8",
  purple: "#a880ff",
  green: "#5dd17b",
  orange: "#ffaa6c",
  teal: "#2ee6c0",
};

// Màu accent của trạm i: ưu tiên station.accent (tên token hoặc mã hex), nếu không
// thì xoay vòng theo FLOW_ACCENTS.
export function accentFor(station, i) {
  const a = station && station.accent;
  if (typeof a === "string") {
    if (ACCENT_NAMES[a]) return ACCENT_NAMES[a];
    if (a.startsWith("#")) return a;
  }
  return FLOW_ACCENTS[i % FLOW_ACCENTS.length];
}

// Chuẩn hoá thời lượng các trạm để LẤP ĐẦY ĐÚNG bodyFrames (độ dài thân video,
// chưa tính end-card). Trạm nào có duration > 0 thì dùng làm trọng số; trạm thiếu
// duration nhận trọng số trung bình; không trạm nào có duration thì chia đều.
// Trả [{ start, end, frames }] (frame, đã làm tròn, liền mạch, phủ kín bodyFrames).
export function stationRanges(stations, bodyFrames) {
  const n = stations.length;
  if (n === 0) return [];
  const raw = stations.map((s) => (s && s.duration > 0 ? s.duration : 0));
  const positives = raw.filter((w) => w > 0);
  let weights;
  if (positives.length === 0) {
    weights = raw.map(() => 1);
  } else {
    const avg = positives.reduce((a, b) => a + b, 0) / positives.length;
    weights = raw.map((w) => (w > 0 ? w : avg));
  }
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const ranges = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const start = Math.round((acc / sum) * bodyFrames);
    acc += weights[i];
    const end = i === n - 1 ? bodyFrames : Math.round((acc / sum) * bodyFrames);
    ranges.push({ start, end, frames: Math.max(0, end - start) });
  }
  return ranges;
}

// Toạ độ "thế giới" của trạm i — rải đều quanh một VÒNG LẶP hình elip, đi theo
// chiều kim đồng hồ: trên trái→phải, xuống cạnh phải, dưới phải→trái, rồi lên cạnh
// trái khép vòng. Bắt đầu ở góc trên-trái (225°). Toạ độ luôn dương (tâm dời đi)
// để SVG đường bay không bị cắt.
const LOOP = { rx: 1.2, ry: 0.62, startDeg: 225 };

export function loopGeometry(W, H) {
  const Rx = W * LOOP.rx;
  const Ry = H * LOOP.ry;
  return { Rx, Ry, cx: Rx + W * 0.5, cy: Ry + H * 0.5 };
}

export function waypoint(i, W, H, n) {
  const { Rx, Ry, cx, cy } = loopGeometry(W, H);
  const count = Math.max(1, n);
  const theta = (LOOP.startDeg * Math.PI) / 180 + (i / count) * Math.PI * 2;
  return { x: cx + Rx * Math.cos(theta), y: cy + Ry * Math.sin(theta) };
}

export function waypoints(n, W, H) {
  return Array.from({ length: n }, (_, i) => waypoint(i, W, H, n));
}

// Điểm trên VÒNG ELIP tại chỉ số phân số fi (vd 1.5 = giữa trạm 1 và 2), kèm góc TIẾP TUYẾN
// (hướng đi theo chiều kim đồng hồ). Dùng cho rocket bay THEO ĐƯỜNG CONG của vòng lặp, khớp
// đường bay nét đứt. Tại fi nguyên = i thì trùng waypoint(i).
export function ellipseArcPoint(fi, n, W, H) {
  const { Rx, Ry, cx, cy } = loopGeometry(W, H);
  const theta = (LOOP.startDeg * Math.PI) / 180 + (fi / Math.max(1, n)) * Math.PI * 2;
  return {
    x: cx + Rx * Math.cos(theta),
    y: cy + Ry * Math.sin(theta),
    angle: Math.atan2(Ry * Math.cos(theta), -Rx * Math.sin(theta)),
  };
}

// Trạm đang hiển thị tại frame.
export function activeIndex(frame, ranges) {
  for (let i = 0; i < ranges.length; i++) {
    if (frame >= ranges[i].start && frame < ranges[i].end) return i;
  }
  return frame < ranges[0].start ? 0 : ranges.length - 1;
}

export function easeInOut(t) {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Tâm của vòng lặp (toạ độ thế giới) — dùng cho cảnh toàn bản đồ.
export function loopCenter(W, H) {
  const { cx, cy } = loopGeometry(W, H);
  return { x: cx, y: cy };
}

// Tỉ lệ zoom để TOÀN BỘ vòng lặp lọt khung (cảnh "bản đồ các hành tinh").
export function overviewScale(W, H) {
  const { Rx, Ry } = loopGeometry(W, H);
  return Math.min((W * 0.92) / (2 * Rx), (H * 0.86) / (2 * Ry));
}

// Chia N caption thành n nhóm liền mạch (theo số lượng); trả chỉ số caption BẮT ĐẦU
// mỗi nhóm. Dùng để NEO trạm theo lời đọc.
export function captionBucketStarts(N, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(Math.floor((i * N) / n));
  return out;
}

// Dựng "kịch bản camera" 3 pha: (1) mở màn TOÀN BẢN ĐỒ rồi zoom vào hành tinh 1;
// (2) du hành — mỗi trạm NEO theo nhóm caption của nó nên camera tới đúng lúc giọng
// đọc nói sang ý đó; (3) zoom out toàn cảnh sau khi hết tiếng.
// captions: [{t:[start,end]}] (giây). Thiếu caption → chia đều theo duration (cũ).
export function buildFlow({ stations, captions = [], bodyFrames, W, H, fps, introSec = 1.6, outroSec = 1.8, moveSec = 1.2, holdFrac = 0.32, walkSec = 0.55, holdSec = 0.6 }) {
  const n = stations.length;
  const wps = waypoints(n, W, H);
  const center = loopCenter(W, H);
  const ovScale = overviewScale(W, H);
  const moveFrames = Math.round(moveSec * fps);
  const caps = Array.isArray(captions) ? captions : [];
  const N = caps.length;

  let ranges;
  let speechEndF;
  if (n > 0 && N >= n) {
    // Ưu tiên khoảng caption do đạo diễn gán (station.caps); nếu không có thì chia đều.
    const hasCaps = stations.every((s) => s && Array.isArray(s.caps) && Number.isInteger(s.caps[0]));
    let starts = hasCaps ? stations.map((s) => Math.max(0, Math.min(N - 1, s.caps[0]))) : captionBucketStarts(N, n);
    // Ép tăng dần nghiêm ngặt, trong biên [0, N-1] (phòng dữ liệu lỗi).
    starts = starts.map((v, i) => (i === 0 ? 0 : Math.min(N - 1, Math.max(v, starts[i - 1] + 1))));
    speechEndF = Math.min(bodyFrames, Math.max(1, Math.round(caps[N - 1].t[1] * fps)));
    ranges = starts.map((capIdx, i) => ({ start: i === 0 ? 0 : Math.round(caps[capIdx].t[0] * fps), end: 0, frames: 0 }));
    for (let i = 0; i < n; i++) {
      ranges[i].end = Math.max(ranges[i].start + 1, i === n - 1 ? speechEndF : ranges[i + 1].start);
      ranges[i].frames = ranges[i].end - ranges[i].start;
    }
  } else {
    ranges = stationRanges(stations, bodyFrames);
    speechEndF = bodyFrames;
  }

  // Intro overview→zoom gói gọn trong phần đầu cửa sổ trạm 1 (không tràn sang trạm 2).
  const introF = Math.max(1, Math.min(Math.round(introSec * fps), Math.floor((ranges[0]?.frames ?? bodyFrames) * 0.6)));
  // LUÔN dành một nhịp outro ở cuối thân: rocket bay về TÂM vòng lặp, camera zoom out toàn
  // cảnh (thấy hết các hành tinh đã cắm cờ) rồi mới tới end-card/CTA. Lấy tối đa outroSec
  // nhưng không quá 60% cửa sổ trạm cuối để trạm cuối vẫn kịp hiện nội dung.
  const lastFrames = ranges[n - 1]?.frames ?? bodyFrames;
  const outroF = Math.max(0, Math.min(Math.round(outroSec * fps), Math.floor(lastFrames * 0.6)));
  const outroStart = bodyFrames - outroF;

  const walkF = Math.max(1, Math.round(walkSec * fps));
  const holdF = Math.max(1, Math.round(holdSec * fps));
  return { n, wps, center, ovScale, ranges, moveFrames, introF, outroF, outroStart, bodyFrames, holdFrac, W, H, walkF, holdF };
}

// Camera {x, y, scale, index, phase} tại frame theo kịch bản buildFlow.
export function flowCameraAt(frame, flow) {
  const { n, wps, center, ovScale, ranges, moveFrames, introF, outroF, outroStart, holdFrac } = flow;
  // Khi BAY giữa hai trạm, lùi camera ra (zoom-out) một nhịp để thấy rõ rocket di chuyển
  // giữa hành tinh vừa rời (đã cắm cờ) và hành tinh sắp tới; tới nơi thì zoom lại =1.
  const travelScale = Math.max(ovScale, 0.62);
  if (n === 0) return { x: center.x, y: center.y, scale: ovScale, index: 0, phase: "intro" };

  // OUTRO: sau khi hết tiếng → zoom out toàn cảnh (xong ~70%, giữ phần còn lại).
  if (outroF > 0 && frame >= outroStart) {
    const last = wps[n - 1] || center;
    const p = easeInOut((frame - outroStart) / Math.max(1, outroF * 0.7));
    return { x: lerp(last.x, center.x, p), y: lerp(last.y, center.y, p), scale: lerp(1, ovScale, p), index: n - 1, phase: "outro" };
  }

  // Trạm đang hoạt động theo cửa sổ TUYỆT ĐỐI (neo theo caption).
  let i = 0;
  for (let k = 0; k < n; k++) { if (frame >= ranges[k].start) i = k; else break; }
  const into = frame - ranges[i].start;

  // INTRO trên trạm 0: giữ toàn cảnh rồi zoom vào hành tinh 1.
  if (i === 0 && frame < introF) {
    const holdF = Math.round(introF * holdFrac);
    if (frame <= holdF) return { x: center.x, y: center.y, scale: ovScale, index: 0, phase: "intro" };
    const p = easeInOut((frame - holdF) / Math.max(1, introF - holdF));
    return { x: lerp(center.x, wps[0].x, p), y: lerp(center.y, wps[0].y, p), scale: lerp(ovScale, 1, p), index: 0, phase: "intro" };
  }

  // Lướt từ trạm trước sang trạm i ở đầu cửa sổ (không quá nửa cửa sổ).
  const mv = Math.min(moveFrames, Math.max(1, Math.round(ranges[i].frames * 0.5)));
  if (i > 0 && into < mv) {
    const e = easeInOut(into / mv);
    const dip = Math.sin(Math.min(1, into / mv) * Math.PI); // 0→1→0: lùi ra giữa hành trình
    const scale = lerp(1, travelScale, dip);
    return { x: lerp(wps[i - 1].x, wps[i].x, e), y: lerp(wps[i - 1].y, wps[i].y, e), scale, index: i, phase: "tour", settle: e };
  }
  return { x: wps[i].x, y: wps[i].y, scale: 1, index: i, phase: "tour", settle: 1 };
}

// ── Hành tinh đa dạng + rocket + cờ ──────────────────────────────────────────

// Bộ kiểu hành tinh xoay vòng theo chỉ số trạm để mỗi video trông đa dạng (Trái Đất,
// Sao Thổ có vành, Mặt Trăng, Sao Hỏa, Sao Hải Vương, Sao Mộc). Ghi đè được bằng
// field station.planet (chỉ nhận giá trị trong danh sách này; sai → quay lại xoay vòng).
export const PLANET_VARIANTS = ["earth", "saturn", "moon", "mars", "neptune", "jupiter"];

export function planetVariantFor(station, i) {
  const p = station && station.planet;
  if (typeof p === "string" && PLANET_VARIANTS.includes(p)) return p;
  const len = PLANET_VARIANTS.length;
  return PLANET_VARIANTS[((i % len) + len) % len];
}

// Vị trí + hướng mũi của rocket tại frame (toạ độ thế giới). Bám theo cùng kịch bản
// pha của flowCameraAt: đậu ở hành tinh 0 lúc intro, BAY từ hành tinh trước sang hành
// tinh i ở đầu cửa sổ (traveling=true, angle = hướng đường bay), rồi ĐẬU tại hành tinh i.
// Trả { x, y, angle(rad), traveling, index }.
export function rocketAt(frame, flow) {
  const { n, wps, center, ranges, moveFrames, introF, outroF, outroStart, W, H } = flow;
  if (!n || !wps || !wps.length) return { x: 0, y: 0, angle: 0, traveling: false, index: 0 };

  // OUTRO: rocket rời hành tinh cuối, BAY về tâm vòng lặp (nhả khói) trong lúc camera zoom out.
  if (outroF > 0 && frame >= outroStart) {
    const last = wps[n - 1];
    const p = easeInOut((frame - outroStart) / Math.max(1, outroF * 0.7));
    return {
      x: lerp(last.x, center.x, p),
      y: lerp(last.y, center.y, p),
      angle: Math.atan2(center.y - last.y, center.x - last.x),
      traveling: p < 0.999,
      index: n - 1,
    };
  }

  let i = 0;
  for (let k = 0; k < n; k++) { if (frame >= ranges[k].start) i = k; else break; }
  const into = frame - ranges[i].start;

  // INTRO: rocket đậu SẴN TRÊN TRẠM (tâm) lúc giữ toàn cảnh, rồi PHÓNG từ trạm tới hành tinh 0
  // trong lúc camera zoom vào.
  if (i === 0 && frame < introF) {
    const holdF = Math.round(introF * (flow.holdFrac ?? 0.32));
    if (frame <= holdF) return { x: center.x, y: center.y, angle: 0, traveling: false, index: 0 };
    const e = easeInOut((frame - holdF) / Math.max(1, introF - holdF));
    const b = wps[0];
    return { x: lerp(center.x, b.x, e), y: lerp(center.y, b.y, e), angle: Math.atan2(b.y - center.y, b.x - center.x), traveling: true, index: 0 };
  }

  // Bay từ hành tinh i-1 sang hành tinh i THEO ĐƯỜNG CONG của vòng elip (không bay thẳng).
  const mv = Math.min(moveFrames, Math.max(1, Math.round(ranges[i].frames * 0.5)));
  if (i > 0 && into < mv) {
    const e = easeInOut(into / mv);
    const p = ellipseArcPoint(i - 1 + e, n, W, H);
    // Nghiêng (bank) vào phía trong khúc cua: dấu theo tích chéo giữa vận tốc và hướng về tâm.
    const vx = Math.cos(p.angle), vy = Math.sin(p.angle);
    const cross = vx * (center.y - p.y) - vy * (center.x - p.x);
    const lean = (cross >= 0 ? 1 : -1) * 12;
    return { x: p.x, y: p.y, angle: p.angle, traveling: true, index: i, lean };
  }
  // Đã hạ cánh — đậu tại hành tinh i.
  return { x: wps[i].x, y: wps[i].y, angle: 0, traveling: false, index: i };
}

// Frame rocket VỪA CHẠM hành tinh i. Hành tinh 0 tính từ khi intro zoom-in xong; các hành
// tinh sau tính từ khi đoạn lướt tới nơi (ranges[i].start + thời lượng lướt). Ngoài biên → Infinity.
export function stationLandFrame(i, flow) {
  const { n, ranges, moveFrames, introF } = flow;
  if (i < 0 || i >= n || !ranges[i]) return Infinity;
  if (i === 0) return introF;
  const mv = Math.min(moveFrames, Math.max(1, Math.round(ranges[i].frames * 0.5)));
  return ranges[i].start + mv;
}

// Frame CỜ được cắm = khi PHI HÀNH GIA đi tới chỗ cờ (rocket chạm + thời gian đi bộ walkF).
export function flagPlantFrame(i, flow) {
  const landF = stationLandFrame(i, flow);
  return Number.isFinite(landF) ? landF + (flow.walkF ?? 0) : Infinity;
}

// Trạng thái phi hành gia tại frame ở hành tinh i: { visible, pos, phase, phaseT }.
// pos 0=ở tên lửa, 1=ở chỗ cờ. phase: "out" (đi ra) → "celebrate" (cắm cờ + ăn mừng) →
// "back" (đi về). phaseT 0..1 là tiến độ trong pha (để component chạy hoạt ảnh nhảy/ăn mừng).
export function astronautWalk(frame, flow, i) {
  const { walkF = 1, holdF = 1 } = flow;
  const landF = stationLandFrame(i, flow);
  if (!Number.isFinite(landF)) return { visible: false, pos: 0, phase: "none", phaseT: 0 };
  const t = frame - landF;
  const total = walkF + holdF + walkF;
  if (t < 0 || t >= total) return { visible: false, pos: 0, phase: "none", phaseT: 0 };
  if (t < walkF) return { visible: true, pos: easeInOut(t / walkF), phase: "out", phaseT: t / walkF };
  if (t < walkF + holdF) return { visible: true, pos: 1, phase: "celebrate", phaseT: (t - walkF) / holdF };
  return { visible: true, pos: easeInOut(1 - (t - walkF - holdF) / walkF), phase: "back", phaseT: (t - walkF - holdF) / walkF };
}

// Số hành tinh đã cắm cờ tính tới frame (dùng cho mức nạp năng lượng của trạm).
export function plantedCount(frame, flow) {
  let c = 0;
  for (let i = 0; i < flow.n; i++) if (frame >= flagPlantFrame(i, flow)) c++;
  return c;
}

// Độ sáng tia nối trạm→hành tinh i (0..1): 0 trước khi cắm cờ, ramp lên 1 trong ~0.4s sau khi cắm.
export function beamIntensity(i, frame, flow, fps = 30) {
  const plantF = flagPlantFrame(i, flow);
  if (!Number.isFinite(plantF) || frame < plantF) return 0;
  const rampF = Math.max(1, Math.round(0.4 * fps));
  return Math.min(1, (frame - plantF) / rampF);
}

// Vị trí camera (toạ độ thế giới) tại frame: khi vào trạm i, camera lướt từ
// waypoint trạm trước sang trạm i trong moveFrames đầu, rồi giữ yên. Tại ranh giới
// hai trạm vị trí liền mạch (cuối trạm i = đầu lướt của trạm i+1).
export function cameraAt(frame, ranges, wps, moveFrames) {
  const i = activeIndex(frame, ranges);
  const cur = wps[i];
  if (i === 0) return { x: cur.x, y: cur.y, index: 0, settle: 1 };
  const prev = wps[i - 1];
  const into = frame - ranges[i].start;
  const p = moveFrames > 0 ? into / moveFrames : 1;
  const e = easeInOut(p);
  return {
    x: prev.x + (cur.x - prev.x) * e,
    y: prev.y + (cur.y - prev.y) * e,
    index: i,
    settle: Math.min(1, Math.max(0, p)),
  };
}

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accentFor, stationRanges, waypoints, buildFlow, flowCameraAt, overviewScale, FLOW_ACCENTS,
  planetVariantFor, PLANET_VARIANTS, rocketAt, flagPlantFrame, ellipseArcPoint, loopGeometry,
  stationLandFrame, astronautWalk, plantedCount, beamIntensity,
} from "./flowLayout.mjs";

const W = 1080, H = 1920, FPS = 30;
const mkStations = (n) => Array.from({ length: n }, (_, i) => ({ card: "hero", title: `S${i}`, duration: 5 }));

test("accentFor: named token, hex, and cycling fallback", () => {
  assert.equal(accentFor({ accent: "gold" }, 0), "#ffe6a8");
  assert.equal(accentFor({ accent: "#abcdef" }, 0), "#abcdef");
  assert.equal(accentFor({}, 0), FLOW_ACCENTS[0]);
  assert.equal(accentFor({}, FLOW_ACCENTS.length), FLOW_ACCENTS[0]);
});

test("stationRanges: contiguous, fills body exactly, no gaps", () => {
  const ranges = stationRanges(mkStations(5), 1000);
  assert.equal(ranges[0].start, 0);
  assert.equal(ranges[4].end, 1000);
  for (let i = 1; i < ranges.length; i++) assert.equal(ranges[i].start, ranges[i - 1].end);
});

test("stationRanges: respects duration weights", () => {
  const ranges = stationRanges([{ duration: 1 }, { duration: 3 }], 800);
  assert.equal(ranges[0].frames, 200);
  assert.equal(ranges[1].frames, 600);
});

test("waypoints form a loop: first and last differ, all coords positive", () => {
  const wps = waypoints(5, W, H);
  assert.equal(wps.length, 5);
  for (const p of wps) { assert.ok(p.x >= 0); assert.ok(p.y >= 0); }
  assert.notDeepEqual(wps[0], wps[4]);
});

test("overviewScale < 1 (zoomed out to fit whole loop)", () => {
  assert.ok(overviewScale(W, H) < 1);
});

// captions covering 0..30s, evenly spaced → easy to reason about anchoring.
function mkCaptions(count, totalSec) {
  const step = totalSec / count;
  return Array.from({ length: count }, (_, i) => ({ t: [i * step, (i + 1) * step] }));
}

test("flowCameraAt: intro starts at overview scale, tour at scale 1, outro returns to overview", () => {
  const stations = mkStations(5);
  const captions = mkCaptions(20, 28); // speech ends 28s, body 30s → 2s outro window
  const flow = buildFlow({ stations, captions, bodyFrames: 900, W, H, fps: FPS });
  const ov = overviewScale(W, H);

  const intro = flowCameraAt(0, flow);
  assert.equal(intro.phase, "intro");
  assert.ok(Math.abs(intro.scale - ov) < 1e-6);

  const tour = flowCameraAt(flow.introF + 5, flow);
  assert.equal(tour.phase, "tour");
  assert.equal(tour.scale, 1);

  assert.ok(flow.outroF > 0, "should reserve an outro window when speech ends before body");
  const outro = flowCameraAt(flow.outroStart + flow.outroF - 1, flow);
  assert.equal(outro.phase, "outro");
  assert.ok(outro.scale < 1);
});

test("buildFlow: stations are ANCHORED to caption-group start times", () => {
  const stations = mkStations(4);
  const captions = mkCaptions(12, 30); // 12 caps / 4 stations = groups start at cap 0,3,6,9
  const flow = buildFlow({ stations, captions, bodyFrames: 900, W, H, fps: FPS });
  // group starts: cap[3].t0=7.5s→225f, cap[6].t0=15s→450f, cap[9].t0=22.5s→675f
  assert.equal(flow.ranges[0].start, 0);
  assert.equal(flow.ranges[1].start, Math.round(7.5 * FPS));
  assert.equal(flow.ranges[2].start, Math.round(15 * FPS));
  assert.equal(flow.ranges[3].start, Math.round(22.5 * FPS));
  // contiguous, last ends at speech end (30s = bodyFrames here)
  for (let i = 1; i < 4; i++) assert.equal(flow.ranges[i].start, flow.ranges[i - 1].end);
});

test("flowCameraAt: camera index matches the active caption group", () => {
  const stations = mkStations(4);
  const captions = mkCaptions(12, 30);
  const flow = buildFlow({ stations, captions, bodyFrames: 900, W, H, fps: FPS });
  // at 16s (cap 6 → group 2), well past intro and any glide, index should be 2
  const cam = flowCameraAt(Math.round(16 * FPS), flow);
  assert.equal(cam.index, 2);
});

test("buildFlow: falls back to even split when fewer captions than stations", () => {
  const flow = buildFlow({ stations: mkStations(5), captions: mkCaptions(2, 10), bodyFrames: 1000, W, H, fps: FPS });
  assert.equal(flow.ranges.length, 5);
  assert.equal(flow.ranges[0].start, 0);
  assert.equal(flow.ranges[4].end, 1000);
});

test("flowCameraAt: zero stations does not throw on intro frame", () => {
  const flow = buildFlow({ stations: [], captions: [], bodyFrames: 600, W, H, fps: FPS });
  assert.doesNotThrow(() => flowCameraAt(0, flow));
});

test("flowCameraAt: zooms out mid-travel between stations, back to 1 when settled", () => {
  const stations = mkStations(5);
  const captions = mkCaptions(20, 28);
  const flow = buildFlow({ stations, captions, bodyFrames: 900, W, H, fps: FPS });
  const mv = Math.min(flow.moveFrames, Math.max(1, Math.round(flow.ranges[1].frames * 0.5)));

  const startMove = flowCameraAt(flow.ranges[1].start, flow); // into=0 → no dip yet
  assert.ok(Math.abs(startMove.scale - 1) < 1e-6);

  const midMove = flowCameraAt(flow.ranges[1].start + Math.round(mv / 2), flow);
  assert.equal(midMove.phase, "tour");
  assert.ok(midMove.scale < 1, "camera should pull back during travel");

  const settled = flowCameraAt(flow.ranges[1].start + mv + 2, flow);
  assert.equal(settled.scale, 1);
});

test("planetVariantFor: cycles through diverse set by index", () => {
  for (let i = 0; i < PLANET_VARIANTS.length * 2; i++) {
    assert.equal(planetVariantFor({}, i), PLANET_VARIANTS[i % PLANET_VARIANTS.length]);
  }
  assert.ok(PLANET_VARIANTS.includes("earth"));
  assert.ok(PLANET_VARIANTS.includes("saturn"));
  assert.ok(PLANET_VARIANTS.includes("moon"));
});

test("planetVariantFor: explicit station.planet overrides; invalid falls back to cycle", () => {
  assert.equal(planetVariantFor({ planet: "saturn" }, 0), "saturn");
  assert.equal(planetVariantFor({ planet: "EARTH" }, 0), PLANET_VARIANTS[0]); // invalid (case) → cycle
  assert.equal(planetVariantFor({ planet: "pluto" }, 1), PLANET_VARIANTS[1]); // unknown → cycle
});

test("rocketAt: launches from station, travels between planets, parks when settled", () => {
  const stations = mkStations(5);
  const captions = mkCaptions(20, 28);
  const flow = buildFlow({ stations, captions, bodyFrames: 900, W, H, fps: FPS });
  const { wps } = flow;

  // frame 0 → rocket ĐẬU TRÊN TRẠM (tâm), chưa bay
  const intro = rocketAt(0, flow);
  assert.equal(intro.traveling, false);
  assert.equal(intro.x, flow.center.x);
  assert.equal(intro.y, flow.center.y);
  // gần cuối intro → đã rời trạm, đang bay tới hành tinh 0
  const launching = rocketAt(flow.introF - 1, flow);
  assert.equal(launching.traveling, true);
  const distToP0 = Math.hypot(launching.x - wps[0].x, launching.y - wps[0].y);
  const distToCenter = Math.hypot(launching.x - flow.center.x, launching.y - flow.center.y);
  assert.ok(distToP0 < distToCenter, "should have left the station toward planet 0");

  // early in station 1's window → mid-flight from planet 0 to planet 1
  const moving = rocketAt(flow.ranges[1].start + 1, flow);
  assert.equal(moving.traveling, true);
  assert.equal(moving.index, 1);
  const between = (v, a, b) => v >= Math.min(a, b) && v <= Math.max(a, b);
  assert.ok(between(moving.x, wps[0].x, wps[1].x));
  assert.ok(between(moving.y, wps[0].y, wps[1].y));
  assert.ok(Number.isFinite(moving.angle));

  // late in station 1's window → landed/parked at planet 1
  const parked = rocketAt(flow.ranges[1].end - 1, flow);
  assert.equal(parked.traveling, false);
  assert.equal(parked.x, wps[1].x);
  assert.equal(parked.y, wps[1].y);
});

test("buildFlow: ALWAYS reserves an outro window (even when speech fills the whole body)", () => {
  // captions covering the entire body → old logic gave outroF=0; now it must still reserve one.
  const flow = buildFlow({ stations: mkStations(5), captions: mkCaptions(20, 30), bodyFrames: 900, W, H, fps: FPS });
  assert.ok(flow.outroF > 0, "outro must be reserved so the camera can zoom out before the CTA");
  assert.ok(flow.outroStart < 900);
});

test("rocketAt + flowCameraAt: outro flies rocket to loop center and zooms camera to overview", () => {
  const flow = buildFlow({ stations: mkStations(5), captions: mkCaptions(20, 30), bodyFrames: 900, W, H, fps: FPS });
  const last = flow.wps[flow.n - 1];
  const near = flow.outroStart + 2;                 // just entered outro → near last planet
  const end = flow.outroStart + flow.outroF - 1;    // end of outro → at center, overview

  const rNear = rocketAt(near, flow);
  const rEnd = rocketAt(end, flow);
  const distTo = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  assert.ok(distTo(rEnd, flow.center) < distTo(rNear, flow.center), "rocket should move toward loop center");
  assert.ok(distTo(rEnd, flow.center) < distTo(rEnd, last), "rocket ends nearer the center than the last planet");

  const camEnd = flowCameraAt(end, flow);
  assert.equal(camEnd.phase, "outro");
  assert.ok(camEnd.scale < 1, "camera zoomed out to overview before CTA");
});

test("ellipseArcPoint: integer index equals the waypoint", () => {
  for (let i = 0; i < 5; i++) {
    const p = ellipseArcPoint(i, 5, W, H);
    const wp = waypoints(5, W, H)[i];
    assert.ok(Math.abs(p.x - wp.x) < 1e-6 && Math.abs(p.y - wp.y) < 1e-6);
  }
});

test("rocketAt: mid-travel point lies ON the ellipse curve, not the straight chord", () => {
  const stations = mkStations(5);
  const captions = mkCaptions(20, 28);
  const flow = buildFlow({ stations, captions, bodyFrames: 900, W, H, fps: FPS });
  const { Rx, Ry, cx, cy } = loopGeometry(W, H);
  const mv = Math.min(flow.moveFrames, Math.max(1, Math.round(flow.ranges[1].frames * 0.5)));

  const r = rocketAt(flow.ranges[1].start + Math.round(mv / 2), flow);
  // on the ellipse: ((x-cx)/Rx)^2 + ((y-cy)/Ry)^2 ≈ 1
  const onEllipse = ((r.x - cx) / Rx) ** 2 + ((r.y - cy) / Ry) ** 2;
  assert.ok(Math.abs(onEllipse - 1) < 1e-6, "rocket must ride the ellipse");

  // and it must NOT be on the straight chord between the two planets (i.e. curved away from it)
  const a = flow.wps[0], b = flow.wps[1];
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const distFromChordMid = Math.hypot(r.x - mid.x, r.y - mid.y);
  assert.ok(distFromChordMid > 20, "rocket should bow along the curve, away from the chord");
});

test("rocketAt: never throws with zero stations", () => {
  const flow = buildFlow({ stations: [], captions: [], bodyFrames: 600, W, H, fps: FPS });
  assert.doesNotThrow(() => rocketAt(0, flow));
});

test("stationLandFrame + flagPlantFrame: land on arrival, flag plants after astronaut walk (walkF)", () => {
  const stations = mkStations(5);
  const captions = mkCaptions(20, 28);
  const flow = buildFlow({ stations, captions, bodyFrames: 900, W, H, fps: FPS });

  assert.equal(stationLandFrame(0, flow), flow.introF);
  assert.equal(flagPlantFrame(0, flow), flow.introF + flow.walkF);
  for (let i = 1; i < 5; i++) {
    const mv = Math.min(flow.moveFrames, Math.max(1, Math.round(flow.ranges[i].frames * 0.5)));
    assert.equal(stationLandFrame(i, flow), flow.ranges[i].start + mv);
    assert.equal(flagPlantFrame(i, flow), flow.ranges[i].start + mv + flow.walkF);
  }
  for (let i = 1; i < 5; i++) assert.ok(flagPlantFrame(i, flow) > flagPlantFrame(i - 1, flow));
  assert.equal(flagPlantFrame(-1, flow), Infinity);
  assert.equal(flagPlantFrame(5, flow), Infinity);
});

test("astronautWalk: goes out (0→1), holds at flag, returns (1→0), then hidden", () => {
  const flow = buildFlow({ stations: mkStations(5), captions: mkCaptions(20, 28), bodyFrames: 900, W, H, fps: FPS });
  const landF = stationLandFrame(2, flow);
  const { walkF, holdF } = flow;

  assert.equal(astronautWalk(landF - 1, flow, 2).visible, false);        // chưa tới
  assert.equal(astronautWalk(landF, flow, 2).phase, "out");              // vừa rời tên lửa, đi ra
  assert.equal(astronautWalk(landF, flow, 2).pos < 0.2, true);
  assert.equal(astronautWalk(landF + walkF, flow, 2).pos, 1);            // tới chỗ cờ
  assert.equal(astronautWalk(landF + walkF + 1, flow, 2).phase, "celebrate"); // ăn mừng
  assert.ok(astronautWalk(landF + walkF + holdF + Math.round(walkF / 2), flow, 2).phase === "back"); // đi về
  assert.equal(astronautWalk(landF + 2 * walkF + holdF, flow, 2).visible, false); // đã vào tên lửa
});

test("plantedCount: monotonic, 0 before first plant, n after last", () => {
  const flow = buildFlow({ stations: mkStations(5), captions: mkCaptions(20, 28), bodyFrames: 900, W, H, fps: FPS });
  assert.equal(plantedCount(flagPlantFrame(0, flow) - 1, flow), 0);
  assert.equal(plantedCount(flagPlantFrame(0, flow), flow), 1);
  assert.equal(plantedCount(flagPlantFrame(4, flow), flow), 5);
  let prev = -1;
  for (let f = 0; f <= 900; f += 30) { const c = plantedCount(f, flow); assert.ok(c >= prev); prev = c; }
});

test("beamIntensity: 0 before plant, ramps to 1 after", () => {
  const flow = buildFlow({ stations: mkStations(5), captions: mkCaptions(20, 28), bodyFrames: 900, W, H, fps: FPS });
  const plantF = flagPlantFrame(1, flow);
  assert.equal(beamIntensity(1, plantF - 1, flow, FPS), 0);
  assert.ok(beamIntensity(1, plantF + 1, flow, FPS) > 0);
  assert.equal(beamIntensity(1, plantF + 999, flow, FPS), 1);
});

test("rocketAt: banks (lean) into the curve while travelling", () => {
  const flow = buildFlow({ stations: mkStations(5), captions: mkCaptions(20, 28), bodyFrames: 900, W, H, fps: FPS });
  const mv = Math.min(flow.moveFrames, Math.max(1, Math.round(flow.ranges[1].frames * 0.5)));
  const r = rocketAt(flow.ranges[1].start + Math.round(mv / 2), flow);
  assert.equal(r.traveling, true);
  assert.ok(Math.abs(r.lean) > 0, "should bank while turning");
});

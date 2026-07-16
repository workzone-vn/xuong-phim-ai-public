export type Pt = { x: number; y: number };
export type PlanetVariant = "earth" | "saturn" | "moon" | "mars" | "neptune" | "jupiter";
export type StationLike = { accent?: string; duration?: number; number?: number; caps?: [number, number]; planet?: string };
export type Range = { start: number; end: number; frames: number };

export const FLOW_ACCENTS: string[];

export function accentFor(station: StationLike | undefined, i: number): string;
export function stationRanges(stations: StationLike[], bodyFrames: number): Range[];
export function waypoint(i: number, W: number, H: number, n: number): Pt;
export function waypoints(n: number, W: number, H: number): Pt[];
export function ellipseArcPoint(fi: number, n: number, W: number, H: number): { x: number; y: number; angle: number };
export function activeIndex(frame: number, ranges: Range[]): number;
export function easeInOut(t: number): number;
export function lerp(a: number, b: number, t: number): number;
export function loopCenter(W: number, H: number): Pt;
export function loopGeometry(W: number, H: number): { Rx: number; Ry: number; cx: number; cy: number };
export function overviewScale(W: number, H: number): number;

export type Cam = { x: number; y: number; scale: number; index: number; phase: "intro" | "tour" | "outro"; settle?: number };
export type CaptionLike = { t: [number, number] };
export type Flow = {
  n: number;
  wps: Pt[];
  center: Pt;
  ovScale: number;
  ranges: Range[];
  moveFrames: number;
  introF: number;
  outroF: number;
  outroStart: number;
  bodyFrames: number;
  holdFrac: number;
  W: number;
  H: number;
  walkF: number;
  holdF: number;
};

export function captionBucketStarts(N: number, n: number): number[];

export function buildFlow(opts: {
  stations: StationLike[];
  captions?: CaptionLike[];
  bodyFrames: number;
  W: number;
  H: number;
  fps: number;
  introSec?: number;
  outroSec?: number;
  moveSec?: number;
  holdFrac?: number;
}): Flow;

export function flowCameraAt(frame: number, flow: Flow): Cam;
export function cameraAt(frame: number, ranges: Range[], wps: Pt[], moveFrames: number): { x: number; y: number; index: number; settle: number };

export const PLANET_VARIANTS: PlanetVariant[];
export function planetVariantFor(station: StationLike | undefined, i: number): PlanetVariant;
export type Rocket = { x: number; y: number; angle: number; traveling: boolean; index: number; lean?: number };
export function rocketAt(frame: number, flow: Flow): Rocket;
export function stationLandFrame(i: number, flow: Flow): number;
export function flagPlantFrame(i: number, flow: Flow): number;
export function astronautWalk(frame: number, flow: Flow, i: number): { visible: boolean; pos: number; phase: "none" | "out" | "celebrate" | "back"; phaseT: number };
export function plantedCount(frame: number, flow: Flow): number;
export function beamIntensity(i: number, frame: number, flow: Flow, fps?: number): number;

export type SceneWindow = { startFrame: number; endFrame: number };

export function sceneWindows(
  scenes: { t?: [number, number] }[] | undefined,
  bodyFrames: number,
  fps: number
): SceneWindow[];

export type CaptionRange = { from: number; to: number };

export function sceneCaptionRanges(
  scenes: { t?: [number, number] }[] | undefined,
  captions: { t?: [number, number] }[] | undefined
): (CaptionRange | null)[];

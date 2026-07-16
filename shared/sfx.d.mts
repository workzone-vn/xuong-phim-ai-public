export const SFX_MODES: readonly ["off", "every", "scene", "sparse", "key", "auto"];
export const SPARSE_GAP_SEC: number;
export function transitionFrames(
  captions: { t: [number, number] }[] | undefined,
  sceneSpecs: { motif?: string; accent?: string }[] | undefined,
  mode: string,
  fps: number,
  beats?: number[]
): number[];

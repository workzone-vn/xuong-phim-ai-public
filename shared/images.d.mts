export type ImageAsset = { id: string; file: string; w: number; h: number; name?: string };
export type ImageSpec = { imageId: string; captionIndex: number };
export type ImageWindow = { file: string; w: number; h: number; from: number; to: number };

export function resolveImageWindows(
  captions: { t: [number, number] }[],
  imageSpecs: ImageSpec[],
  images: ImageAsset[],
  opts?: { minSec?: number; endSec?: number }
): ImageWindow[];

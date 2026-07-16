export const FPS = 30;

export const ASPECTS = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
};

export function dimsFor(aspect) {
  return ASPECTS[aspect] || ASPECTS["9:16"];
}

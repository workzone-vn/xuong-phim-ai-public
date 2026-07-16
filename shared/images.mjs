// Tính cửa sổ thời gian (giây) để hiện mỗi ảnh: bắt đầu ở caption được gán, kéo dài ít nhất
// minSec, nhưng không chồng ảnh kế tiếp và không tràn vào EndCard (endSec).
export function resolveImageWindows(captions, imageSpecs, images, opts = {}) {
  const minSec = opts.minSec ?? 3;
  const endSec = opts.endSec;
  if (!Array.isArray(captions) || !Array.isArray(imageSpecs) || !Array.isArray(images)) return [];
  const byId = new Map(images.map((im) => [im.id, im]));

  const valid = [];
  for (const spec of imageSpecs) {
    if (!spec) continue;
    const im = byId.get(spec.imageId);
    const ci = spec.captionIndex;
    if (!im || !Number.isInteger(ci) || ci < 0 || ci >= captions.length) continue;
    valid.push({ im, ci, from: captions[ci].t[0] });
  }
  valid.sort((a, b) => a.from - b.from);

  const out = [];
  for (let i = 0; i < valid.length; i++) {
    const { im, ci, from } = valid[i];
    let to = Math.max(captions[ci].t[1], from + minSec);
    const nextFrom = i + 1 < valid.length ? valid[i + 1].from : Infinity;
    to = Math.min(to, nextFrom);
    if (typeof endSec === "number") to = Math.min(to, endSec);
    if (to <= from) continue; // không còn chỗ hiển thị
    out.push({ file: im.file, w: im.w ?? 0, h: im.h ?? 0, from, to });
  }
  return out;
}

// Trích thuật ngữ / từ khoá NỔI BẬT từ một câu để làm hiệu ứng "float to the top".
// Bắt: acronym viết HOA >=2 ký tự (RNN, LSTM, GPT, AI, API, LLM, GPT-4) và
// từ ghép kiểu CamelCase / Hoa-gạch-Hoa (ChatGPT, Self-Attention).
export function extractKeywords(text, max = 2) {
  const s = String(text || "");
  const out = [];
  const seen = new Set();
  for (const raw of s.split(/\s+/)) {
    // bỏ dấu câu ở hai đầu, giữ chữ/số/gạch nối bên trong
    const w = raw.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}\-]+$/u, "");
    if (!w) continue;
    const acronym = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(w) && /[A-Z]/.test(w) && w.replace(/[^A-Z0-9]/g, "").length >= 2;
    const camel = /[a-z][A-Z]/.test(w) || /^[A-Z][a-z]+(?:-[A-Z][a-z]+)+$/.test(w);
    if (!acronym && !camel) continue;
    const key = w.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
    if (out.length >= max) break;
  }
  return out;
}

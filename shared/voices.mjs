// Catalog giọng TTS đa provider. provider quyết định backend nào xử lý voice đó.
export const VOICES = [
  { id: "Vietnamese_Serene_Man", label: "Vietnamese Serene Man — MiniMax (nam, điềm tĩnh)", provider: "minimax", lang: "vi" },
  { id: "English_exciting_actor_vv1", label: "Exciting Actor — Rapid, Energetic, Casual (English, MiniMax)", provider: "minimax", lang: "en" },
  // ID "Enlish_…" là chính tả THẬT phía MiniMax — đừng "sửa" thành English_.
  { id: "Enlish_analytical_scholar_vv1", label: "Analytical Scholar — Crisp, Nasal, Intellectual (English, MiniMax, giọng Anh-Anh)", provider: "minimax", lang: "en" },
  { id: "Algenib", label: "Algenib — Gemini (trầm, chắc)", provider: "gemini" },
  { id: "Kore", label: "Kore — Gemini (nữ, rõ ràng)", provider: "gemini" },
  { id: "Puck", label: "Puck — Gemini (nam, trẻ trung)", provider: "gemini" },
  { id: "Charon", label: "Charon — Gemini (nam, trầm ấm)", provider: "gemini" },
  { id: "Aoede", label: "Aoede — Gemini (nữ, nhẹ nhàng)", provider: "gemini" },
  { id: "Leda", label: "Leda — Gemini (nữ, tươi)", provider: "gemini" },
  { id: "Orus", label: "Orus — Gemini (nam, mạnh)", provider: "gemini" },
  { id: "Fenrir", label: "Fenrir — Gemini (nam, lực)", provider: "gemini" },
  { id: "Zephyr", label: "Zephyr — Gemini (nữ, sáng)", provider: "gemini" },
  { id: "Sulafat", label: "Sulafat — Gemini (nữ, ấm)", provider: "gemini" },
];

export const DEFAULT_VOICE = "Vietnamese_Serene_Man";
export const VOICE_IDS = VOICES.map((v) => v.id);
export const providerForVoice = (id) => VOICES.find((v) => v.id === id)?.provider || "gemini";
// Giọng MiniMax dùng trong app (VN + EN) — dùng cho dropdown chọn giọng theo video.
export const MINIMAX_VOICES = VOICES.filter((v) => v.provider === "minimax");

import * as api from "../api";

// Orchestrate the real "Tạo video" sequence: save script → TTS (+captions) → illustrate
// (Claude splits scenes + Composio generates one stickman image per scene, using the
// project's Style). Reports coarse stages to the overlay. Returns the updated script.
export async function runGeneration(
  id: string,
  patch: Partial<api.Script>,
  onStage: (stage: string, pct: number) => void
): Promise<api.Script> {
  onStage("Đang lưu kịch bản…", 8);
  await api.updateScript(id, patch);

  onStage("Đang tạo giọng đọc…", 25);
  await api.ttsScript(id); // MiniMax VO + Whisper/aligned captions

  onStage("Đang vẽ ảnh & căn timeline…", 62);
  const { script } = await api.illustrate(id); // scenes + per-scene images

  onStage("Hoàn tất", 100);
  return script;
}

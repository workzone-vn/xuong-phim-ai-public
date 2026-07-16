import { Stickman } from "../../../src/templates/Stickman";
import type { Script } from "../api";

// Only the stickman template is surfaced in Xưởng Phim AI.
export const STICKMAN = Stickman as unknown as React.FC<any>;

// bare = preview "chỉ animation": tắt SFX + nhạc + CTA end-card.
export function propsForScript(s: Script, opts: { bare?: boolean } = {}) {
  const bare = !!opts.bare;
  return {
    voPath: `audio/vo_${s.id}.mp3`,
    captions: s.captions || [],
    scenes: s.scenes ?? undefined,
    subtitles: (s as any).burn_captions ?? !((s.platform === "youtube") && (s.aspect === "16:9" || s.format === "long")),
    keywordsOn: (s as any).keywords_on ?? true,
    kickersOn: (s as any).kickers_on ?? true,
    imageFxOn: (s as any).image_fx ?? true,
    ctaText: s.cta_text,
    ctaSubtext: s.cta_subtext,
    ctaAudioPath: bare ? null : (s.cta_audio_path || null),
    cta_duration: s.cta_duration ?? 4,
    brandText: (s as any).brand_text ?? null,
    brandLogoPath: (s as any).brand_logo ?? null,
    endcardTheme: (s as any).endcard_theme ?? null,
    hideOutro: bare,
    sfxMode: bare ? "off" : ((s as any).sfx_mode ?? "off"),
    sfxVolume: (s as any).sfx_volume ?? 0.5,
    sfxTransition: (s as any).sfx_transition ?? "sfx/whoosh-soft.mp3",
    sfxImpact: (s as any).sfx_impact ?? "sfx/ding.mp3",
    sfxBeats: (s as any).sfx_beats ?? undefined,
    musicPath: bare ? null : ((s as any).music_path || null),
    musicVolume: (s as any).music_volume ?? 0.12,
    title: s.title,
  };
}

export function dimsOf(s: Script): { width: number; height: number; fps: number; durationInFrames: number } {
  const fps = s.fps || 30;
  const width = s.width || (s.aspect === "16:9" ? 1920 : s.aspect === "1:1" ? 1080 : 1080);
  const height = s.height || (s.aspect === "16:9" ? 1080 : s.aspect === "1:1" ? 1080 : 1920);
  const durationInFrames = Math.max(1, Math.round(fps * (s.duration_sec || 12)));
  return { width, height, fps, durationInFrames };
}

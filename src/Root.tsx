import { Composition } from "remotion";
import { ExplainerList } from "./templates/ExplainerList";
import { KineticSubtitle } from "./templates/KineticSubtitle";
import { CoverCard } from "./templates/CoverCard";
import { SpatialFlow } from "./templates/SpatialFlow";
import { Stickman } from "./templates/Stickman";
import scriptData from "./data/scripts.json";

const FPS = 30;
const W = 1080;
const H = 1920;

const TEMPLATES: Record<string, React.FC<any>> = {
  explainer_list: ExplainerList,
  kinetic: KineticSubtitle,
  spatial_flow: SpatialFlow,
  stickman: Stickman,
};

type Caption = { t: [number, number]; text: string };

type AdScript = {
  id: string;
  title: string;
  mode?: "ad";
  template: "kinetic";
  duration_sec: number;
  voiceover_vn: string;
  captions: Caption[];
  cta_text?: string;
  cta_subtext?: string;
  width?: number; height?: number; fps?: number;
  music_path?: string | null; music_volume?: number;
};

type InformativeScript = {
  id: string;
  title: string;
  mode: "informative";
  template: "explainer_list";
  duration_sec: number;
  voiceover_vn: string;
  captions: Caption[];
  hook: { headline: string; subhead?: string; duration: number };
  sections: {
    number: number;
    title: string;
    bullets: string[];
    duration: number;
  }[];
  recap?: { title: string; duration: number };
  cta_duration?: number;
  cta_text?: string;
  cta_subtext?: string;
  width?: number; height?: number; fps?: number;
  music_path?: string | null; music_volume?: number;
};

type Script = AdScript | InformativeScript;

export const Root: React.FC = () => {
  return (
    <>
      {(scriptData.scripts as unknown as Script[]).map((s) => {
        const Component = TEMPLATES[s.template];
        if (!Component) {
          console.warn(`[Root] Unknown template "${s.template}" for ${s.id}`);
          return null;
        }
        const compositionId = s.id.replace(/_/g, "-");
        const width = (s as any).width ?? W;
        const height = (s as any).height ?? H;
        const compFps = (s as any).fps ?? FPS;
        const baseProps = {
          voPath: `audio/vo_${s.id}.mp3`,
          captions: s.captions,
          ctaText: s.cta_text || "Đặt lịch tư vấn miễn phí →",
          ctaSubtext: s.cta_subtext || "workzone.vn · 30 phút Google Meet",
          ctaAudioPath: (s as any).cta_audio_path || null,
          cta_duration: (s as any).cta_duration ?? 4,
          brandText: (s as any).brand_text ?? null,
          brandLogoPath: (s as any).brand_logo ?? null,
          endcardTheme: (s as any).endcard_theme ?? null,
          sfxMode: (s as any).sfx_mode ?? "off",
          sfxVolume: (s as any).sfx_volume ?? 0.5,
          sfxTransition: (s as any).sfx_transition ?? "sfx/whoosh-soft.mp3",
          sfxImpact: (s as any).sfx_impact ?? "sfx/ding.mp3",
          sfxBeats: (s as any).sfx_beats ?? undefined,
          stickerSpecs: (s as any).sticker_specs ?? undefined,
          stickersOn: !!(s as any).stickers_on,
          musicPath: (s as any).music_path || null,
          musicVolume: (s as any).music_volume ?? 0.12,
          // Phụ đề karaoke nướng cứng: mặc định TẮT với YouTube video dài (dùng CC), BẬT còn lại.
          subtitles: (s as any).burn_captions ?? !((s as any).platform === "youtube" && ((s as any).aspect === "16:9" || (s as any).format === "long")),
          keywordsOn: (s as any).keywords_on ?? true,
          kickersOn: (s as any).kickers_on ?? true,
          imageFxOn: (s as any).image_fx ?? true,
          title: (s as any).title,
          sceneSpecs: (s as any).scene_specs,
          images: (s as any).images ?? undefined,
          imageSpecs: (s as any).image_specs ?? undefined,
          stations: (s as any).stations ?? undefined,
          scenes: (s as any).scenes ?? undefined,
          flowLabel: (s as any).flow_label ?? undefined,
        };
        const extraProps =
          s.mode === "informative"
            ? {
                hook: s.hook,
                sections: s.sections,
                recap: s.recap,
                cta_duration: s.cta_duration ?? 4,
              }
            : {};
        return (
          <Composition
            key={s.id}
            id={compositionId}
            component={Component}
            durationInFrames={Math.round(compFps * s.duration_sec)}
            fps={compFps}
            width={width}
            height={height}
            defaultProps={{ ...baseProps, ...extraProps }}
          />
        );
      })}
      {/* Ảnh bìa (cover) cho feed — render still: `remotion still cover out.jpg --props {...}` */}
      <Composition
        id="cover"
        component={CoverCard}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ hook: "Work Zone", accent: null as string | null, sticker: null as string | null }}
      />
      {/* Bản 16:9 (1280×720) cho thumbnail YouTube — CoverCard tự co giãn theo kích thước comp */}
      <Composition
        id="cover-wide"
        component={CoverCard}
        durationInFrames={1}
        fps={30}
        width={1280}
        height={720}
        defaultProps={{ hook: "Work Zone", accent: null as string | null, sticker: null as string | null }}
      />
    </>
  );
};

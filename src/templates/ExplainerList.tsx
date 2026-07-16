import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
} from "remotion";
import { Soundtrack } from "../components/Soundtrack";
import { HookSection } from "../components/HookSection";
import { ExplainerSection, ExplainerSectionData } from "../components/ExplainerSection";
import { RecapGrid } from "../components/RecapGrid";
import { EndCard } from "../components/EndCard";
import { Captions } from "../components/Captions";
import "../components/FontLoader";
import type { CompositionProps } from "../components/types";

export type ExplainerListProps = CompositionProps & {
  hook: { headline: string; subhead?: string; duration: number };
  sections: ExplainerSectionData[];
  recap?: { title: string; duration: number };
  cta_duration?: number;
};

export const ExplainerList: React.FC<ExplainerListProps> = ({
  voPath,
  captions,
  ctaText,
  ctaSubtext,
  musicPath,
  musicVolume,
  hook,
  sections,
  recap,
  cta_duration = 4,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  let cursor = 0;
  const HOOK_START = cursor;
  cursor += Math.round(hook.duration * fps);
  const HOOK_END = cursor;

  const sectionRanges = sections.map((s) => {
    const start = cursor;
    cursor += Math.round(s.duration * fps);
    return { data: s, start, end: cursor };
  });

  const RECAP_START = cursor;
  if (recap) cursor += Math.round(recap.duration * fps);
  const RECAP_END = cursor;

  const ENDCARD_START = cursor;
  const endCardOp = interpolate(frame, [ENDCARD_START, ENDCARD_START + 25], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const bgScale = interpolate(frame, [0, durationInFrames], [1, 1.04]);

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(180deg, #060c1f 0%, #02050d 100%)",
        overflow: "hidden",
      }}
    >
      <Soundtrack voPath={voPath} musicPath={musicPath} musicVolume={musicVolume} />

      <AbsoluteFill style={{ transform: `scale(${bgScale})` }}>
        <BackgroundGrid />

        <HookSection
          headline={hook.headline}
          subhead={hook.subhead}
          startFrame={HOOK_START}
          endFrame={HOOK_END}
        />

        {sectionRanges.map((s, i) => (
          <ExplainerSection
            key={i}
            data={s.data}
            startFrame={s.start}
            endFrame={s.end}
            index={i}
            totalSections={sections.length}
          />
        ))}

        {recap && (
          <RecapGrid
            title={recap.title}
            sections={sections.map((s) => ({ number: s.number, title: s.title }))}
            startFrame={RECAP_START}
            endFrame={RECAP_END}
          />
        )}
      </AbsoluteFill>

      {frame >= ENDCARD_START && (
        <AbsoluteFill style={{ opacity: endCardOp }}>
          <EndCard ctaText={ctaText} subText={ctaSubtext} />
        </AbsoluteFill>
      )}

      {frame < ENDCARD_START && <Captions captions={captions} />}
    </AbsoluteFill>
  );
};

const BackgroundGrid: React.FC = () => {
  const frame = useCurrentFrame();
  const drift = (frame * 0.4) % 80;
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 1080 1920"
      style={{ position: "absolute", inset: 0, opacity: 0.14 }}
    >
      <defs>
        <pattern
          id="grid-info"
          width="80"
          height="80"
          patternUnits="userSpaceOnUse"
          x={drift}
          y={drift}
        >
          <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#3d6da8" strokeWidth="0.6" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid-info)" />
    </svg>
  );
};

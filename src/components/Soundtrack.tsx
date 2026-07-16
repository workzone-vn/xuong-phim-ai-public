import { Audio, staticFile, useVideoConfig, interpolate, useCurrentFrame } from "remotion";
import { BRAND } from "../brand/tokens";

export const Soundtrack: React.FC<{
  voPath: string;
  musicPath?: string | null;
  musicVolume?: number;
}> = ({ voPath, musicPath, musicVolume = BRAND.audio.musicVolume }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  // Mốc fade phải tăng đơn điệu nghiêm ngặt, kể cả khi video rất ngắn — nếu không
  // interpolate sẽ ném lỗi "inputRange must be monotonically increasing".
  const fadeIn = Math.min(Math.round(fps * 0.5), Math.floor(durationInFrames / 3));
  const fadeOut = Math.min(Math.round(fps * 1), Math.floor(durationInFrames / 3));
  const fadeOutStart = durationInFrames - fadeOut;
  // Cần 0 < fadeIn < fadeOutStart < durationInFrames (tăng nghiêm ngặt).
  const canFade = fadeIn > 0 && fadeOutStart > fadeIn && fadeOutStart < durationInFrames;
  const musicVol =
    canFade
      ? interpolate(
          frame,
          [0, fadeIn, fadeOutStart, durationInFrames],
          [0, musicVolume, musicVolume, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
        )
      : musicVolume; // video quá ngắn để fade → giữ volume cố định
  return (
    <>
      <Audio src={staticFile(voPath)} volume={BRAND.audio.voVolume} />
      {musicPath ? <Audio src={staticFile(musicPath)} volume={musicVol} /> : null}
    </>
  );
};

export type Word = { t: [number, number]; text: string };
export type Caption = {
  t: [number, number];
  text: string;
  words?: Word[];
};

export type CompositionProps = {
  voPath: string;
  captions: Caption[];
  ctaText?: string;
  ctaSubtext?: string;
  musicPath?: string | null;
  musicVolume?: number;
};

export type Sticker = {
  key: string;
  file: string;
  label: string;
  emotion: string;
  keywords: string[];
  when: string;
  enabled?: boolean;
};
export const DEFAULT_STICKERS: Sticker[];
export const STICKER_KEYS: string[];
export function defaultStickerFile(key: string): string | null;

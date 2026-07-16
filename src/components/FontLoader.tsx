import { loadFont } from "@remotion/google-fonts/BeVietnamPro";

const { fontFamily } = loadFont("normal", {
  weights: ["400", "500", "700", "800"],
});

export const FONT_FAMILY = fontFamily;

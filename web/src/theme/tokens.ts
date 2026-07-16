// Design tokens — dark theme, exact values from the Claude Design mockup
// (`Xưởng Phim AI.dc.html` inline override) + `_ds/wz/colors_and_type.css` fonts.
export const C = {
  canvas: "#121212",
  surfaceSoft: "#161618",
  surfaceCard: "#1c1c1e",
  creamStrong: "#2a2a2c",
  dark: "#000",
  darkElevated: "#242426",
  hairline: "#2f2f2f",
  hairlineSoft: "#262628",
  ink: "#fff",
  bodyStrong: "rgba(255,255,255,.92)",
  body: "rgba(255,255,255,.74)",
  muted: "rgba(255,255,255,.58)",
  mutedSoft: "rgba(255,255,255,.42)",
  primary: "#FE2C55",
  primaryActive: "#C71840",
  success: "#2DD284",
  accentTeal: "#25F4EE",
  accentAmber: "#FFB332",
  error: "#c64545",
} as const;

export const FONT = {
  display: '"Cormorant Garamond","Tiempos Headline",Garamond,"Times New Roman",serif',
  body: '"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
  mono: '"JetBrains Mono",ui-monospace,monospace',
} as const;

// Warm hue → gradient placeholder for images not yet generated (mockup's bg(h)).
export function hueBg(h: number): string {
  return `radial-gradient(125% 95% at 28% 18%, hsl(${h} 46% 34%), hsl(${h + 14} 42% 15%) 58%, #14110f 100%)`;
}

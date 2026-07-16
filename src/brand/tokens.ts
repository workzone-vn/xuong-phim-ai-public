export const BRAND = {
  bg: { deep: "#03050d", base: "#060c1f", card: "#0a1230" },
  cyan: { primary: "#29c5ff", soft: "#6cc4ff", glow: "rgba(108,196,255,0.7)" },
  accent: { teal: "#2ee6c0", gold: "#ffe6a8", purple: "#a880ff", orange: "#ffaa6c", green: "#5dd17b" },
  text: { strong: "#ffffff", muted: "rgba(255,255,255,0.6)", tagline: "#5b6b85" },
  font: "BeVietnamPro, sans-serif",
  gradients: {
    bgMain: "linear-gradient(180deg, #060c1f 0%, #03050d 100%)",
    endCard: "radial-gradient(ellipse at center, #0a1230 0%, #03050d 70%)",
    underline: "linear-gradient(90deg, transparent, #6cc4ff, transparent)",
  },
  caption: {
    veil: "rgba(8,14,28,0.55)", blur: 12, radius: 24,
    color: "#ffffff", shadow: "0 4px 24px rgba(0,0,0,0.6)",
  },
  // Vùng an toàn cho 9:16 trên TikTok (For You feed). Các phần tử UI của TikTok
  // (tabs Following/For You ở trên, cột nút like/comment/share bên phải, username +
  // caption + nhạc + nav ở dưới) che lấp mép màn hình. Giữ logo/headline/phụ đề
  // trong các margin này (đơn vị: tỉ lệ theo chiều cao/rộng khung dọc).
  safeZone: {
    top: 0.11,          // chừa status bar + tabs Following/For You
    bottom: 0.2,        // chừa username + caption + nhạc + thanh điều hướng
    contentWidth: 0.72, // bề rộng nội dung tối đa để không bị cột nút bên phải che
  },
  motion: { soft: { damping: 14, stiffness: 70 }, caption: { damping: 12, stiffness: 90 } },
  audio: { voVolume: 1.0, musicVolume: 0.12 },
  logoGlow: "drop-shadow(0 0 40px rgba(120,200,255,0.4))",
} as const;

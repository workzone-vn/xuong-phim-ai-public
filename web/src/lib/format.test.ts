import { describe, it, expect } from "vitest";
import { genCode, codeFor, statusOf, statusLabel, formatBadge, estDurSec, wordCount, fmtDur } from "./format";

describe("genCode", () => {
  it("produces WZ- + 4 chars from the safe alphabet", () => {
    const code = genCode(() => 0);
    expect(code).toBe("WZ-AAAA");
    expect(genCode()).toMatch(/^WZ-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
  });
});

describe("codeFor", () => {
  it("is stable for the same id", () => {
    expect(codeFor("wz_tiktok_900")).toBe(codeFor("wz_tiktok_900"));
    expect(codeFor("wz_tiktok_900")).toMatch(/^WZ-[A-Z2-9]{4}$/);
  });
});

describe("statusOf / statusLabel", () => {
  it("draft when no audio/captions", () => {
    expect(statusOf({})).toBe("draft");
    expect(statusLabel({})).toBe("Bản nháp");
  });
  it("voiced when captions exist", () => {
    expect(statusOf({ captions: [{}] })).toBe("voiced");
    expect(statusLabel({ hasAudio: true })).toBe("Đã tạo giọng");
  });
  it("rendered wins", () => {
    expect(statusOf({ hasVideo: true, captions: [{}] })).toBe("rendered");
    expect(statusLabel({ rendered: true })).toBe("Đã xuất");
  });
});

describe("formatBadge", () => {
  it("maps aspect/format", () => {
    expect(formatBadge("9:16")).toBe("9:16");
    expect(formatBadge("16:9")).toBe("16:9");
    expect(formatBadge(undefined, "long")).toBe("16:9");
    expect(formatBadge("1:1")).toBe("1:1");
  });
});

describe("estDurSec / wordCount / fmtDur", () => {
  it("counts words and floors at 6s", () => {
    expect(wordCount("một hai ba")).toBe(3);
    expect(estDurSec("")).toBe(6);
    expect(estDurSec(Array(52).fill("từ").join(" "))).toBe(20);
  });
  it("formats duration", () => {
    expect(fmtDur(9)).toBe("9s");
    expect(fmtDur(75)).toBe("1:15");
  });
});

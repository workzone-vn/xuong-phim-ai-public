import test from "node:test";
import assert from "node:assert/strict";
import { buildAuthUrl, mapReportToMetrics, completionFromRetention } from "./ytAnalytics.mjs";

test("buildAuthUrl contains client, redirect, scopes, offline access", () => {
  const u = new URL(buildAuthUrl({ clientId: "abc.apps.googleusercontent.com", redirectUri: "http://localhost:7777/api/youtube/callback" }));
  assert.equal(u.origin + u.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(u.searchParams.get("client_id"), "abc.apps.googleusercontent.com");
  assert.equal(u.searchParams.get("redirect_uri"), "http://localhost:7777/api/youtube/callback");
  assert.equal(u.searchParams.get("access_type"), "offline");
  assert.equal(u.searchParams.get("prompt"), "consent");
  assert.match(u.searchParams.get("scope") || "", /yt-analytics\.readonly/);
  assert.match(u.searchParams.get("scope") || "", /youtube\.readonly/);
});

test("mapReportToMetrics maps columnHeaders/rows to perf fields", () => {
  const report = {
    columnHeaders: [
      { name: "views" }, { name: "likes" }, { name: "shares" }, { name: "comments" },
      { name: "averageViewDuration" }, { name: "averageViewPercentage" },
    ],
    rows: [[1200, 80, 15, 9, 42, 63.4]],
  };
  const m = mapReportToMetrics(report);
  assert.equal(m.views, 1200);
  assert.equal(m.likes, 80);
  assert.equal(m.shares, 15);
  assert.equal(m.comments, 9);
  assert.equal(m.avg_watch_pct, 63); // averageViewPercentage rounded
});

test("mapReportToMetrics returns {} when no rows", () => {
  assert.deepEqual(mapReportToMetrics({ columnHeaders: [], rows: [] }), {});
  assert.deepEqual(mapReportToMetrics(null), {});
});

test("completionFromRetention takes audienceWatchRatio at the end of the curve", () => {
  const report = {
    columnHeaders: [{ name: "elapsedVideoTimeRatio" }, { name: "audienceWatchRatio" }],
    rows: [[0, 1.0], [0.5, 0.6], [0.95, 0.42], [1.0, 0.38]],
  };
  assert.equal(completionFromRetention(report), 38);
  assert.equal(completionFromRetention({ rows: [] }), null);
});

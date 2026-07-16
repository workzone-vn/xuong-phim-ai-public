import test from "node:test";
import assert from "node:assert/strict";
import { tick } from "./scheduler.mjs";

test("tick runs each due rule and advances its next_run", () => {
  const ran = [];
  const rules = [
    { id: "a", enabled: true, every_hours: 1, next_run: new Date(0).toISOString() },
    { id: "b", enabled: true, every_hours: 2, next_run: new Date(9999999).toISOString() }, // not due
    { id: "c", enabled: false, every_hours: 1, next_run: new Date(0).toISOString() },       // disabled
  ];
  const out = tick({ rules, nowMs: 10, runRule: (r) => ran.push(r.id) });
  assert.deepEqual(ran, ["a"]);
  const a = out.rules.find((r) => r.id === "a");
  assert.equal(Date.parse(a.next_run), 10 + 3600e3);
  // untouched rules keep their next_run
  assert.equal(out.rules.find((r) => r.id === "b").next_run, rules[1].next_run);
});

test("tick with no due rules runs nothing", () => {
  const ran = [];
  const rules = [{ id: "a", enabled: true, every_hours: 1, next_run: new Date(5000).toISOString() }];
  const out = tick({ rules, nowMs: 1000, runRule: (r) => ran.push(r.id) });
  assert.deepEqual(ran, []);
  assert.equal(out.ran.length, 0);
});

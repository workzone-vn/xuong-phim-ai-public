import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  whisperVenvDir, whisperImports, findSystemPython, ensureWhisperPython, _resetWhisperCache,
} from "./whisper-setup.mjs";
import { loadEnv } from "./env.mjs";

test("whisperVenvDir sits next to PIPELINE_ROOT (survives app refresh)", () => {
  const d = whisperVenvDir();
  assert.ok(path.isAbsolute(d));
  assert.equal(path.basename(d), ".whisper-venv");
});

test("whisperImports is false for a bogus python, true for a real whisper python", () => {
  assert.equal(whisperImports("/no/such/python"), false);
  assert.equal(whisperImports(""), false);
  // If this dev machine has a configured whisper python, it must import cleanly.
  const configured = loadEnv().PYTHON_BIN;
  if (configured && fs.existsSync(configured)) {
    assert.equal(whisperImports(configured), true, "configured PYTHON_BIN should import faster_whisper");
  }
});

test("findSystemPython returns an absolute-ish python3 or null, never throws", () => {
  const p = findSystemPython();
  assert.ok(p === null || typeof p === "string");
});

test("ensureWhisperPython reuses a working PYTHON_BIN without provisioning", () => {
  const configured = loadEnv().PYTHON_BIN;
  if (!(configured && fs.existsSync(configured) && whisperImports(configured))) return; // skip if dev machine lacks it
  _resetWhisperCache();
  const py = ensureWhisperPython();
  assert.equal(py, configured, "should return the already-working configured python, not build a new venv");
  // PYTHON_BIN có thể chính LÀ venv tự cài (sau lần provision đầu) — khi đó venv tồn tại là đúng.
  if (configured !== path.join(whisperVenvDir(), "bin", "python")) {
    assert.equal(fs.existsSync(whisperVenvDir()), false, "must NOT provision a venv when one already works");
  }
});

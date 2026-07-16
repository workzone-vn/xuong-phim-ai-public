import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnPath, resolveClaudeBin, mergeEnvText } from "./env.mjs";

// App đóng gói (Finder) chỉ có PATH tối thiểu → spawnPath phải bổ sung thư mục bin người dùng
// để spawn `claude`/`node` không bị ENOENT.
test("spawnPath bổ sung các thư mục bin người dùng và giữ PATH hiện có", () => {
  const before = process.env.PATH;
  process.env.PATH = "/usr/bin:/bin"; // mô phỏng PATH tối thiểu của Finder-launch
  try {
    const dirs = spawnPath().split(path.delimiter);
    assert.ok(dirs.includes("/usr/bin") && dirs.includes("/bin"), "giữ PATH gốc");
    assert.ok(dirs.includes("/opt/homebrew/bin"), "thêm /opt/homebrew/bin");
    assert.ok(dirs.some((d) => d.endsWith(path.join(".local", "bin"))), "thêm ~/.local/bin");
  } finally {
    process.env.PATH = before;
  }
});

test("spawnPath khử trùng lặp thư mục", () => {
  const before = process.env.PATH;
  process.env.PATH = "/opt/homebrew/bin:/opt/homebrew/bin:/usr/bin";
  try {
    const dirs = spawnPath().split(path.delimiter);
    assert.equal(dirs.filter((d) => d === "/opt/homebrew/bin").length, 1);
  } finally {
    process.env.PATH = before;
  }
});

// resolveClaudeBin trả về một chuỗi không rỗng (đường dẫn tuyệt đối nếu tìm thấy, hoặc "claude").
test("resolveClaudeBin trả về binary để spawn", () => {
  const bin = resolveClaudeBin();
  assert.equal(typeof bin, "string");
  assert.ok(bin.length > 0);
  // Nếu không phải fallback thì phải là đường dẫn tuyệt đối có đuôi /claude.
  if (bin !== "claude") assert.ok(path.isAbsolute(bin) && bin.endsWith("claude"));
});

// Gốc lỗi lệch phụ đề: install cũ thiếu PYTHON_BIN/WHISPER_MODEL vì seed .env chỉ chạy một lần.
test("mergeEnvText thêm khoá còn thiếu, GIỮ NGUYÊN giá trị người dùng", () => {
  const existing = "MINIMAX_API_KEY=user-secret\n";
  const incoming = "MINIMAX_API_KEY=bundle-default\nPYTHON_BIN=/x/.venv/bin/python\nWHISPER_MODEL=base\n";
  const { text, added } = mergeEnvText(existing, incoming);
  assert.deepEqual(added, ["PYTHON_BIN", "WHISPER_MODEL"], "chỉ thêm khoá thiếu");
  assert.ok(/MINIMAX_API_KEY=user-secret/.test(text), "không đè giá trị user");
  assert.ok(!/MINIMAX_API_KEY=bundle-default/.test(text), "không nhân đôi/ghi đè bằng default");
  assert.ok(/PYTHON_BIN=\/x\/\.venv\/bin\/python/.test(text));
  assert.ok(/WHISPER_MODEL=base/.test(text));
});

test("mergeEnvText không đổi gì khi đã đủ khoá", () => {
  const existing = "PYTHON_BIN=/a\nWHISPER_MODEL=base\n";
  const { text, added } = mergeEnvText(existing, "PYTHON_BIN=/b\nWHISPER_MODEL=large\n");
  assert.deepEqual(added, []);
  assert.equal(text, existing);
});

test("mergeEnvText seed toàn bộ khi .env rỗng + bỏ qua comment/dòng trống", () => {
  const { text, added } = mergeEnvText("", "# header\n\nPYTHON_BIN=/p\n");
  assert.deepEqual(added, ["PYTHON_BIN"]);
  assert.equal(text, "PYTHON_BIN=/p\n");
});

import test from "node:test";
import assert from "node:assert/strict";
import { extractKeywords } from "./keywords.mjs";

test("extractKeywords catches uppercase acronyms", () => {
  assert.deepEqual(extractKeywords("Trước Transformer, các mô hình như RNN hay LSTM phải đọc."), ["RNN", "LSTM"]);
});

test("extractKeywords catches camelCase / hyphenated tech terms", () => {
  assert.deepEqual(extractKeywords("Cơ chế Self-Attention giúp ChatGPT hiểu.", 2), ["Self-Attention", "ChatGPT"]);
});

test("extractKeywords catches acronyms with digits/hyphen", () => {
  assert.deepEqual(extractKeywords("Mô hình GPT-4 và API mới."), ["GPT-4", "API"]);
});

test("extractKeywords returns [] when no notable terms", () => {
  assert.deepEqual(extractKeywords("mọi thứ chạy tự động và nhẹ nhàng"), []);
});

test("extractKeywords dedupes and respects max", () => {
  assert.deepEqual(extractKeywords("AI và AI và LLM và RAG", 2), ["AI", "LLM"]);
});

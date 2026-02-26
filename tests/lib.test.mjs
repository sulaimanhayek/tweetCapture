import test from "node:test";
import assert from "node:assert/strict";
import { buildTweetBlocks, getTweetIdFromUrl, normalizeNotionId } from "../src/lib.js";

test("getTweetIdFromUrl parses tweet id", () => {
  assert.equal(getTweetIdFromUrl("https://x.com/alice/status/1234567890"), "1234567890");
  assert.equal(getTweetIdFromUrl("https://x.com/home"), null);
});

test("normalizeNotionId normalizes valid ids", () => {
  const raw = "0123456789abcdef0123456789abcdef";
  assert.equal(normalizeNotionId(raw), "01234567-89ab-cdef-0123-456789abcdef");
  assert.equal(normalizeNotionId("bad"), null);
});

test("buildTweetBlocks creates text, links, media and screenshot blocks", () => {
  const blocks = buildTweetBlocks({
    url: "https://x.com/alice/status/123",
    text: "hello world",
    author: "Alice",
    handle: "alice",
    postedAt: "2026-02-26T00:00:00.000Z",
    id: "123",
    links: ["https://example.com"],
    mediaUrls: ["https://pbs.twimg.com/media/example.jpg"]
  }, "11111111-2222-3333-4444-555555555555");

  assert.ok(Array.isArray(blocks));
  assert.equal(blocks[1].type, "quote");
  assert.equal(blocks[1].quote.rich_text[0].text.content, "hello world");
  assert.equal(blocks[2].type, "bookmark");

  const hasUploadedScreenshot = blocks.some((b) => b.type === "image" && b.image?.type === "file_upload");
  const hasExternalMedia = blocks.some((b) => b.type === "image" && b.image?.type === "external");
  const hasLinkList = blocks.some((b) => b.type === "bulleted_list_item");

  assert.equal(hasUploadedScreenshot, true);
  assert.equal(hasExternalMedia, true);
  assert.equal(hasLinkList, true);
});

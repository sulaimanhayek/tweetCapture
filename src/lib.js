export function getTweetIdFromUrl(url) {
  if (!url) return null;
  const match = url.match(/\/status\/(\d+)/);
  return match ? match[1] : null;
}

export function normalizeNotionId(id) {
  if (!id) return null;
  const cleaned = id.trim().replace(/-/g, "");
  if (!/^[a-f0-9]{32}$/i.test(cleaned)) return null;
  return `${cleaned.slice(0, 8)}-${cleaned.slice(8, 12)}-${cleaned.slice(12, 16)}-${cleaned.slice(16, 20)}-${cleaned.slice(20)}`;
}

export function extractPageTitle(page) {
  if (!page?.properties) return "Untitled";
  const titleProp = Object.values(page.properties).find((p) => p?.type === "title");
  const titleArray = titleProp?.title || [];
  if (!titleArray.length) return "Untitled";
  return titleArray.map((t) => t?.plain_text || "").join("").trim() || "Untitled";
}

function paragraphBlock(text) {
  return {
    object: "block",
    type: "paragraph",
    paragraph: {
      rich_text: [{ type: "text", text: { content: text } }]
    }
  };
}

function listLinkBlock(url) {
  return {
    object: "block",
    type: "bulleted_list_item",
    bulleted_list_item: {
      rich_text: [
        {
          type: "text",
          text: {
            content: url,
            link: { url }
          }
        }
      ]
    }
  };
}

export function buildTweetBlocks(tweet, screenshotFileUploadId = null) {
  const capturedAt = new Date();
  const capturedDate = capturedAt.toLocaleDateString("en-US");
  const capturedTime = capturedAt.toLocaleTimeString("en-US");

  const lines = [];
  const authorLine = tweet.author && tweet.handle ? `${tweet.author} (@${tweet.handle})` : tweet.author || (tweet.handle ? `@${tweet.handle}` : "Unknown author");
  lines.push(`Author: ${authorLine}`);
  lines.push(`URL: ${tweet.url}`);
  lines.push(`Captured: ${capturedAt.toISOString()}`);
  if (tweet.postedAt) lines.push(`Posted: ${tweet.postedAt}`);
  if (tweet.id) lines.push(`Tweet ID: ${tweet.id}`);

  const blocks = [
    {
      object: "block",
      type: "heading_3",
      heading_3: {
        rich_text: [{ type: "text", text: { content: `Captured Tweet, ${capturedDate} ${capturedTime}` } }]
      }
    },
    {
      object: "block",
      type: "quote",
      quote: {
        rich_text: [{ type: "text", text: { content: tweet.text || "(No tweet text extracted)" } }]
      }
    },
    {
      object: "block",
      type: "bookmark",
      bookmark: {
        url: tweet.url
      }
    }
  ];

  if (screenshotFileUploadId) {
    blocks.push({
      object: "block",
      type: "image",
      image: {
        type: "file_upload",
        file_upload: {
          id: screenshotFileUploadId
        }
      }
    });
  }

  const mediaUrls = Array.isArray(tweet.mediaUrls) ? [...new Set(tweet.mediaUrls)] : [];
  for (const mediaUrl of mediaUrls) {
    blocks.push({
      object: "block",
      type: "image",
      image: {
        type: "external",
        external: {
          url: mediaUrl
        }
      }
    });
  }

  for (const line of lines) blocks.push(paragraphBlock(line));

  const links = Array.isArray(tweet.links) ? [...new Set(tweet.links)] : [];
  if (links.length) {
    blocks.push({
      object: "block",
      type: "heading_3",
      heading_3: {
        rich_text: [{ type: "text", text: { content: "Links in Tweet" } }]
      }
    });
    for (const url of links) blocks.push(listLinkBlock(url));
  }

  blocks.push({
    object: "block",
    type: "divider",
    divider: {}
  });

  return blocks;
}

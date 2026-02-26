import { buildTweetBlocks, normalizeNotionId } from "./lib.js";

const NOTION_VERSION = "2022-06-28";
const TWEET_CAPTURE_TITLE = "TweetCapture";

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "saveTweet") {
    saveTweetToNotion(msg.tweet, msg.screenshotDataUrl)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});

async function notionJsonFetch(path, token, payload = null, method = "POST") {
  const headers = {
    "Authorization": `Bearer ${token}`,
    "Notion-Version": NOTION_VERSION
  };
  if (payload !== null) headers["Content-Type"] = "application/json";

  const res = await fetch(`https://api.notion.com/v1${path}`, {
    method,
    headers,
    body: payload === null ? undefined : JSON.stringify(payload)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.message || `Notion API error (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

async function notionFormFetch(path, token, formData) {
  const res = await fetch(`https://api.notion.com/v1${path}`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Notion-Version": NOTION_VERSION
    },
    body: formData
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.message || `Notion API error (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

function extractTitleText(obj) {
  const titleParts = obj?.title || [];
  if (Array.isArray(titleParts) && titleParts.length) {
    return titleParts.map((t) => t?.plain_text || "").join("").trim();
  }

  const properties = obj?.properties || {};
  for (const value of Object.values(properties)) {
    if (value?.type !== "title") continue;
    const chunks = value.title || [];
    return chunks.map((t) => t?.plain_text || "").join("").trim();
  }

  return "";
}

function getTitlePropertyCandidates(database) {
  const properties = database?.properties || {};
  const candidates = [];

  for (const [name, definition] of Object.entries(properties)) {
    if (definition?.type === "title") candidates.push(name);
  }
  for (const name of Object.keys(properties)) {
    const lower = name.toLowerCase();
    if (lower === "name" || lower === "title") candidates.push(name);
  }

  candidates.push("Name", "title", "Title", "name");
  return [...new Set(candidates)];
}

function getUserEntryTitle(tweet) {
  if (tweet?.handle) return `@${tweet.handle}`;
  if (tweet?.author) return tweet.author.trim();
  return "Unknown User";
}

async function getSettings() {
  const stored = await chrome.storage.sync.get(["notionToken", "tweetCaptureDatabaseId", "tweetCapturePageId"]);
  const notionToken = stored.notionToken?.trim();

  // Backward compatibility: if old key was used, accept it as candidate database id.
  const rawDb = stored.tweetCaptureDatabaseId || stored.tweetCapturePageId || "";
  const tweetCaptureDatabaseId = normalizeNotionId(rawDb);

  if (!notionToken) {
    throw new Error("Missing Notion token. Open extension Options and set it first.");
  }

  return { notionToken, tweetCaptureDatabaseId };
}

async function findTweetCaptureDatabase(notionToken) {
  const results = await notionJsonFetch("/search", notionToken, {
    query: TWEET_CAPTURE_TITLE,
    page_size: 50
  });

  const databases = (results.results || []).filter((item) => item.object === "database");
  if (!databases.length) return null;

  const exact = databases.find((db) => extractTitleText(db).toLowerCase() === TWEET_CAPTURE_TITLE.toLowerCase());
  return exact || databases[0];
}

async function resolveDatabase(notionToken, presetDatabaseId) {
  if (presetDatabaseId) {
    try {
      const db = await notionJsonFetch(`/databases/${presetDatabaseId}`, notionToken, null, "GET");
      return db;
    } catch (_error) {
      // Stored ID might be stale (for example, old page ID). Fall through to discovery.
    }
  }

  const found = await findTweetCaptureDatabase(notionToken);
  if (!found) {
    throw new Error("Could not find a Notion database named TweetCapture. Create/share it, or set Database ID in Options.");
  }

  const fullDatabase = await notionJsonFetch(`/databases/${found.id}`, notionToken, null, "GET");
  await chrome.storage.sync.set({ tweetCaptureDatabaseId: fullDatabase.id });
  return fullDatabase;
}

async function findOrCreateUserPage(notionToken, database, userEntryTitle) {
  const queryResult = await notionJsonFetch(`/databases/${database.id}/query`, notionToken, {
    page_size: 100
  });

  const existing = (queryResult?.results || []).find(
    (page) => extractTitleText(page).toLowerCase() === userEntryTitle.toLowerCase()
  );
  if (existing) {
    return existing;
  }

  const titleCandidates = getTitlePropertyCandidates(database);
  let lastError = null;

  for (const propName of titleCandidates) {
    try {
      return await notionJsonFetch("/pages", notionToken, {
        parent: { database_id: database.id },
        properties: {
          [propName]: {
            title: [{ type: "text", text: { content: userEntryTitle } }]
          }
        }
      });
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) {
    throw new Error(`Could not create user entry in TweetCapture database: ${lastError.message}`);
  }

  throw new Error("Could not create user entry in TweetCapture database.");
}

async function appendTweetToPage(pageId, notionToken, tweet, screenshotFileUploadId) {
  const children = buildTweetBlocks(tweet, screenshotFileUploadId);
  return notionJsonFetch(`/blocks/${pageId}/children`, notionToken, { children }, "PATCH");
}

async function saveTweetToNotion(tweet, screenshotDataUrl) {
  if (!tweet?.url) throw new Error("No tweet data received from page.");

  const { notionToken, tweetCaptureDatabaseId } = await getSettings();
  const database = await resolveDatabase(notionToken, tweetCaptureDatabaseId);
  const userEntryTitle = getUserEntryTitle(tweet);
  const userPage = await findOrCreateUserPage(notionToken, database, userEntryTitle);

  let screenshotFileUploadId = null;
  try {
    screenshotFileUploadId = await uploadScreenshotToNotion(notionToken, screenshotDataUrl);
  } catch (error) {
    const msg = String(error?.message || "");
    if (!msg.toLowerCase().includes("invalid request url")) throw error;
    screenshotFileUploadId = null;
  }
  await appendTweetToPage(userPage.id, notionToken, tweet, screenshotFileUploadId);

  return {
    databaseId: database.id,
    userPageId: userPage.id,
    userEntryTitle
  };
}

async function uploadScreenshotToNotion(notionToken, screenshotDataUrl) {
  if (!screenshotDataUrl) return null;

  const filename = `tweetcapture-${Date.now()}.png`;

  const created = await notionJsonFetch("/file_uploads", notionToken, {
    mode: "single_part",
    filename,
    content_type: "image/png"
  });

  if (!created?.id) throw new Error("Could not create Notion file upload session.");

  const blob = await fetch(screenshotDataUrl).then((res) => res.blob());
  const formData = new FormData();
  formData.append("file", blob, filename);

  await notionFormFetch(`/file_uploads/${created.id}/send`, notionToken, formData);
  return created.id;
}

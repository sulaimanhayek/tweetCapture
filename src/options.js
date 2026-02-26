import { normalizeNotionId } from "./lib.js";

const notionTokenNode = document.getElementById("notionToken");
const databaseIdNode = document.getElementById("tweetCaptureDatabaseId");
const saveBtn = document.getElementById("saveBtn");
const statusNode = document.getElementById("status");

init();

async function init() {
  const stored = await chrome.storage.sync.get(["notionToken", "tweetCaptureDatabaseId"]);
  notionTokenNode.value = stored.notionToken || "";
  databaseIdNode.value = stored.tweetCaptureDatabaseId || "";
}

saveBtn.addEventListener("click", async () => {
  const notionToken = notionTokenNode.value.trim();
  const rawDatabaseId = databaseIdNode.value.trim();

  if (!notionToken) {
    setStatus("Notion token is required.", true);
    return;
  }

  let tweetCaptureDatabaseId = "";
  if (rawDatabaseId) {
    const normalized = normalizeNotionId(rawDatabaseId);
    if (!normalized) {
      setStatus("Database ID is invalid. It must be a 32-char Notion ID.", true);
      return;
    }
    tweetCaptureDatabaseId = normalized;
  }

  await chrome.storage.sync.set({
    notionToken,
    tweetCaptureDatabaseId,
    tweetCapturePageId: ""
  });
  setStatus("Saved.");
});

function setStatus(text, isError = false) {
  statusNode.textContent = text;
  statusNode.style.color = isError ? "#a11b1b" : "#0a6a24";
}

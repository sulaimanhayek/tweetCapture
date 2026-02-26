const captureBtn = document.getElementById("captureBtn");
const statusNode = document.getElementById("status");
const openOptions = document.getElementById("openOptions");

openOptions.addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
});

captureBtn.addEventListener("click", async () => {
  setStatus("Extracting tweet...");
  captureBtn.disabled = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || (!tab.url.includes("x.com") && !tab.url.includes("twitter.com"))) {
      throw new Error("Open x.com or twitter.com first.");
    }

    const extraction = await extractTweetFromTab(tab.id);
    if (!extraction?.ok || !extraction.tweet) {
      throw new Error(extraction?.error || "Tweet extraction failed.");
    }

    setStatus("Capturing screenshot...");
    const screenshotDataUrl = await captureAndCropTweet(tab.windowId, extraction.tweet.captureRect);

    setStatus("Saving to Notion...");
    const result = await chrome.runtime.sendMessage({
      type: "saveTweet",
      tweet: extraction.tweet,
      screenshotDataUrl
    });

    if (!result?.ok) {
      throw new Error(result?.error || "Could not save tweet to Notion.");
    }

    setStatus(`Saved under ${result.userEntryTitle}\nDatabase: ${result.databaseId}`);
  } catch (error) {
    setStatus(`Error: ${error.message}`);
  } finally {
    captureBtn.disabled = false;
  }
});

function setStatus(text) {
  statusNode.textContent = text;
}

async function extractTweetFromTab(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: "extractTweet" });
  } catch (error) {
    const message = error?.message || "";
    const missingReceiver = message.includes("Receiving end does not exist");
    if (!missingReceiver) throw error;
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["src/content.js"]
  });

  return chrome.tabs.sendMessage(tabId, { type: "extractTweet" });
}

async function captureAndCropTweet(windowId, rect) {
  if (!rect || !rect.width || !rect.height) return null;

  const fullDataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  return cropToRect(fullDataUrl, rect);
}

async function cropToRect(dataUrl, rect) {
  const imageBlob = await fetch(dataUrl).then((res) => res.blob());
  const bitmap = await createImageBitmap(imageBlob);

  const scale = bitmap.width / rect.viewportWidth;
  const padding = 12;

  const sx = Math.max(0, Math.floor((rect.left - padding) * scale));
  const sy = Math.max(0, Math.floor((rect.top - padding) * scale));
  const sw = Math.max(1, Math.ceil((rect.width + padding * 2) * scale));
  const sh = Math.max(1, Math.ceil((rect.height + padding * 2) * scale));

  const safeWidth = Math.min(sw, bitmap.width - sx);
  const safeHeight = Math.min(sh, bitmap.height - sy);

  const canvas = document.createElement("canvas");
  canvas.width = safeWidth;
  canvas.height = safeHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize screenshot canvas.");

  ctx.drawImage(bitmap, sx, sy, safeWidth, safeHeight, 0, 0, safeWidth, safeHeight);
  bitmap.close();

  return canvas.toDataURL("image/png");
}

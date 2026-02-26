(() => {
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== "extractTweet") return;

    try {
      const tweet = extractTweetFromPage();
      sendResponse({ ok: true, tweet });
    } catch (error) {
      sendResponse({ ok: false, error: error.message });
    }
  });

  function extractTweetFromPage() {
    const url = location.href;
    const statusMatch = url.match(/\/status\/(\d+)/);
    const targetTweetId = statusMatch ? statusMatch[1] : null;

    const tweetArticles = [...document.querySelectorAll('article[data-testid="tweet"]')];
    if (!tweetArticles.length) throw new Error("No tweets found on this page.");

    let chosen = null;
    if (targetTweetId) {
      chosen = tweetArticles.find((article) => {
        const link = article.querySelector('a[href*="/status/"]');
        return link?.getAttribute("href")?.includes(`/status/${targetTweetId}`);
      });
    }
    if (!chosen) chosen = tweetArticles[0];

    chosen.scrollIntoView({ block: "center", inline: "nearest" });

    const textNode = chosen.querySelector('[data-testid="tweetText"]');
    const text = textNode ? textNode.innerText.trim() : "";

    const links = [...chosen.querySelectorAll('[data-testid="tweetText"] a[href]')]
      .map((a) => a.getAttribute("href") || "")
      .filter(Boolean)
      .map((href) => (href.startsWith("http") ? href : new URL(href, location.origin).toString()));

    const timeAnchor = chosen.querySelector('a[href*="/status/"] time')?.closest('a[href*="/status/"]');
    let tweetUrl = "";
    if (timeAnchor) {
      const href = timeAnchor.getAttribute("href");
      tweetUrl = href?.startsWith("http") ? href : new URL(href, location.origin).toString();
    }

    const handleMatch = tweetUrl.match(/x\.com\/(.*?)\/status\//) || tweetUrl.match(/twitter\.com\/(.*?)\/status\//);
    const handle = handleMatch ? handleMatch[1] : "";

    const displayNameNode = chosen.querySelector('[data-testid="User-Name"] span');
    const author = displayNameNode ? displayNameNode.textContent.trim() : "";

    const postedAt = chosen.querySelector("time")?.getAttribute("datetime") || "";
    const idMatch = (tweetUrl || url).match(/\/status\/(\d+)/);

    const mediaUrls = [
      ...new Set([
        ...[...chosen.querySelectorAll('img[src*="pbs.twimg.com/media"]')].map((img) => img.src),
        ...[...chosen.querySelectorAll('video[poster]')].map((video) => video.getAttribute("poster") || "")
      ].filter(Boolean))
    ];

    const rect = chosen.getBoundingClientRect();

    return {
      id: idMatch ? idMatch[1] : targetTweetId,
      url: tweetUrl || url,
      text,
      author,
      handle,
      postedAt,
      links: [...new Set(links)],
      mediaUrls,
      captureRect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight
      }
    };
  }
})();

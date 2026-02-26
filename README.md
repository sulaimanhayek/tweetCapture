# TweetCapture Chrome Extension

Capture tweets from x.com/twitter.com and append them into a Notion database named `TweetCapture`.

## What it does
- Click extension icon on a tweet page.
- Click `Capture Current Tweet`.
- Captures tweet card screenshot (cropped) and uploads it to Notion.
- Extracts plain tweet text, links, media URLs, author, handle, tweet URL, tweet timestamp.
- Saves each tweet under a per-user database entry page.
- Multiple tweets from the same user go to the same entry page.

## Notion database structure
- Database name: `TweetCapture`
- Must include one Title column (default `Name` is fine).
- Entry page title format: `@handle` (falls back to author name).

## Setup
1. Create a Notion internal integration and copy token.
2. In Notion, create database titled `TweetCapture`.
3. Share `TweetCapture` database with that integration.
4. Load this extension in Chrome:
   - Go to `chrome://extensions`
   - Enable Developer mode
   - Click `Load unpacked`
   - Select this repository folder
5. Open extension `Options`:
   - Set `Notion Token`
   - Optional: set explicit `TweetCapture Database ID`

## Test
Run:

```bash
npm test
```

## Notes
- If database ID is not set, extension searches Notion for database titled `TweetCapture`.
- Token is stored in Chrome sync storage for your profile.
- If tweet contains images/video thumbnails, extension adds external media blocks when available.

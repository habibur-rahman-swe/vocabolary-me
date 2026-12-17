# Bangla Vocab Builder

Bangla Vocab Builder is a lightweight Chrome extension for collecting English words and phrases with Bangla meanings, then practicing them with a self-paced True-or-False challenge.

## Features

- Select text on a webpage, right-click, and choose **Add to Bangla Vocab**.
- Add a Bangla meaning in the in-page form; the selected text and source page are captured automatically.
- Practice by deciding whether a randomly paired English word and Bangla meaning match.
- Review saved entries and their source links in **All Words**.
- Delete individual entries or delete all entries after confirmation.
- Practice without daily limits; continue with **Next** whenever you are ready.

## Install in Chrome

1. Download or clone this project.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Choose **Load unpacked** and select the project's `extension/` folder.
4. Open the extension popup and select **Choose storage file**. Choose where to create `bangla-vocab.json`.
5. Select text on a regular webpage, right-click it, and choose **Add to Bangla Vocab**.

Chrome restricts extensions from injecting into some pages, including Chrome settings and the Chrome Web Store. Use a regular webpage to save vocabulary.

## Storage and privacy

The extension has no build step or external runtime dependencies. Saved entries are stored in the selected local JSON file and mirrored in `chrome.storage.local`. The JSON file contains:

```json
{
  "version": 1,
  "updatedAt": "2026-01-01T00:00:00.000Z",
  "words": [
    {
      "id": "unique-id",
      "word": "example",
      "meaning": "উদাহরণ",
      "articleUrl": "https://example.com/article",
      "articleTitle": "Example article",
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

The extension writes the complete list to the JSON file whenever a word is saved or deleted. Words are not automatically expired or removed. They remain until you delete them from **All Words**. If Chrome no longer grants access to the selected file, use **Reconnect storage file** in the popup or dashboard; the browser-storage mirror remains available as a fallback.

## Challenge

Open the dashboard from the extension popup with **Open Challenge**. Each round randomly chooses True/False or multiple choice, and independently chooses English-to-Bangla or Bangla-to-English. True/False rounds pair a saved English word and Bangla meaning. Multiple-choice rounds show four distinct answers in the selected direction, with exactly one correct answer. If fewer than four distinct answers are available, the round falls back to True/False. English words shown in questions or answer choices have a speaker button. Correct answers add 1 point and incorrect answers subtract 1 point. The daily score is saved in Chrome storage and resets at midnight in the computer's local timezone. After answering, the dashboard shows the correct match and a link to the source article.
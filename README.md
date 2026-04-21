# LinkedIn Post Filter

A Chrome extension that suppresses unwanted posts from the LinkedIn feed.

## What it hides

- **Promoted** posts and ads
- **Suggested** posts
- **Recommended for you** widgets
- **Jobs recommended for you** carousels
- **See who's hiring** prompts

## Installation

1. Clone or download this repo
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select this directory

To pick up new versions, click the refresh icon on the extension card after pulling changes.

## How it works

A content script runs on `linkedin.com/feed` and watches for dynamically loaded posts via `MutationObserver`. It detects unwanted posts by matching visible label text (e.g. "Promoted", "Suggested") inside feed post containers, then hides the containing card. CSS class names on LinkedIn are obfuscated and change frequently, so the filter relies on element roles, `componentkey` attributes, and text content instead.

## Adding new filters

Add label strings to `SUPPRESSED_LABELS` in `content.js`. The match is case-insensitive and uses `startsWith`, so `"Promoted"` also catches `"Promoted by Acme Corp"`.

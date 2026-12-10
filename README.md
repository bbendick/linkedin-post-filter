# LinkedIn Post Filter

A Chrome extension that gives you control over what appears in your LinkedIn feed.

## Installation

1. Clone or download this repo
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select this directory

To pick up new versions, click the refresh icon on the extension card after pulling changes.

## Pinning the extension

Click the puzzle piece icon in the Chrome toolbar, find **LinkedIn Post Filter**, and click the pin icon. This keeps the extension icon visible in your toolbar so you can open the controls at any time without digging through the extensions menu.

## What you can control

All filters are individual toggles — blue/left means shown, grey/right means hidden. Your settings persist across sessions.

**Post types**
- Posts from People
- Posts from Companies
- Posts from Groups

**Activity** (posts surfaced because someone in your network reacted or engaged)
- Reposts, Comments, Insightful, Likes, Loves, Celebrates, Supports, Haha
- Job Updates

**Noise** (hidden by default)
- Promoted posts and ads
- Suggested posts
- Job Recommendations
- Recommended for You
- See Who's Hiring

**Previously Seen Posts**
- Turn this off to hide posts you already scrolled past on an earlier visit. Useful for catching up after time away: when the tab gets slow, reload the page to free memory, and what you've already read stays out of the way.
- A post counts as seen once at least half of it (or half the screen) has been visible. History is kept on your computer for 45 days. Use **Clear seen history** in the popup to reset it.

## Hidden-post bars

Hidden posts collapse into slim bars ("5 hidden posts · click to show"), one bar per 5 hidden posts. Click a bar to show those posts. The bars stop the feed from loading endlessly: if hidden posts took up no space, LinkedIn's infinite scroll would keep loading new posts nonstop, which could crash the tab.

## How it works

A content script runs on `linkedin.com/feed` and watches for posts via `MutationObserver`. It categorizes each post by inspecting visible text and DOM structure — avoiding LinkedIn's obfuscated CSS class names entirely in favor of element roles, `componentkey` attributes, and text content — then hides or shows it based on your current filter settings. New posts are processed in batches, and hiding is done through an injected stylesheet rather than inline styles.

## Adding new filters

To add a new label-based filter (like "Promoted"), add an entry to `FILTERS` in `content.js` with `type: "label"` and the text to match. The match is case-insensitive and uses `startsWith`.

To add a new activity type (like "Likes"), add an entry with `type: "activity"` and the phrase that appears in the activity header (e.g. `"likes this"`). The match uses `endsWith`.

Then add the corresponding entry to `FILTER_GROUPS` in `popup.js`.

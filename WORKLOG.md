# Worklog

## Current state

- Version 0.0.19 (uncommitted). Stopped here on 2026-12-09 by the user's decision; see the last entry.
- Crash cause known: LinkedIn's own JS heap grows ~12–14 MB per loaded post until it hits the ~4.4 GB limit (~350 posts). Filtering makes you reach it ~5x faster. The extension can't free that memory.
- Known issue, left as is: when nearly everything is filtered, the bars can make the feed shorter than the window. Mouse-wheel scrolling still loads more posts.
- Open (only if picked up again): decide whether to commit 0.0.19. Unverified: seen-ID stability across reloads, and the extension-off baseline.

## Entries

### 2026-12-09: Investigated renderer crashes (no code change)

Created this worklog (it didn't exist before). History before this point is in git log only.

Symptom: Chrome "Error code: 5" on the LinkedIn feed with the extension on; far more posts get suppressed than are visible.

Likely causes found in content.js:
1. Feedback loop with infinite scroll. Hidden posts take no height, so LinkedIn's load-more sentinel stays in the viewport and it keeps fetching. Hidden posts stay in the DOM (with images/video), so memory grows without limit until the tab is killed. This is the most likely main cause.
2. `innerText` on every `<p>` of every post forces synchronous layout. Many posts arrive per batch, so this causes layout thrashing.
3. A `setTimeout` per post plus `querySelectorAll` on every added node under a `document.body` subtree observer means a lot of work per mutation.
4. A post is classified once at 150ms and the result is cached in `data-li-key`. If the header hasn't rendered by then, the post gets the wrong category ("people") permanently.
5. The ancestor walk added in e1ddfab writes inline `display` on every wrapper up to `[data-display-contents]`. If that marker is ever missing, it walks all the way to `<body>` and hides the feed container. It also fights React's own style writes.

Suggested refactor (not yet decided): CSS class + injected stylesheet (`:has()` for the wrappers) in place of inline styles; `textContent` scoped to the header; batch processing in one rAF/idle pass; a cap on consecutive hidden posts that shows a "N hidden, load more" stub to break the loop; pause/strip media in hidden posts.

### 2026-12-09: Refactor for crashes + seen-posts memory (0.0.19)

The user said bar placeholders were OK after I explained that infinite scroll still works, just paced by scrolling. They also wanted a way to catch up after weeks away, which led to the seen-posts memory.

Changes in content.js:
- Hiding now uses `data-li-hidden` / `data-li-bar` attributes plus an injected stylesheet in place of inline `style.display`.
- The parent-hiding loop is now capped at 10 levels. If no `[data-display-contents]` boundary is found within that, only the post itself is hidden. Previously it could walk all the way up to `<body>`.
- Runs of hidden posts collapse into 32px bars, one bar per 5 hidden posts (BAR_CHUNK). A bar's count can't grow without limit, so the feed keeps getting longer as hidden posts arrive and LinkedIn's load-more trigger moves off screen. Clicking a bar reveals that chunk.
- Per-post setTimeout replaced with a single batched queue (150ms). All reads happen before any writes, so the page lays out once per batch.
- A post is categorized only once its header has rendered (an hr or profile/company/group link), retrying up to 8 times. This fixes posts being stuck as "people" when classified too early.
- The observer skips nodes added inside a post. Only top-level `listitem[componentkey]` elements count as posts. Previously nested ones would have matched too; I don't know whether any exist in LinkedIn's DOM.
- Videos are paused when a post is hidden. Other heavy content isn't removed, because LinkedIn's own code still expects those elements to exist.
- New "seen" filter (default: shown). Post ID = activity URN from componentkey or links if present, else author path + hash of the first 200 chars of body text. The timestamp is avoided because it changes daily. A post is marked seen through an IntersectionObserver (50% of the post or 50% of the viewport). Stored in chrome.storage.local `li-seen`, pruned to 45 days and 30k entries. Only IDs from previous page loads get hidden.

Rejected:
- Switching to `textContent`. LinkedIn may include visually-hidden duplicate text, which would break the `endsWith`/`startsWith` matching. Batching the `innerText` reads addresses the layout cost instead.
- Deleting hidden posts from the DOM, because it would break LinkedIn's own code.

popup: added a "Previously Seen Posts" toggle and a "Clear seen history (N)" button. README updated. Version 0.0.18 → 0.0.19.

Not verified: no live test yet. I don't know whether LinkedIn's componentkey or links contain a URN, so seen IDs may all be fingerprints.

### 2026-12-09: 0.0.19 tested by user: no noticeable improvement

The user reports the refactor "didn't appreciably change anything". The details aren't known yet: whether bars appear, whether loading still runs away, whether the tab still crashes. I tried to look at it directly, but Claude in Chrome tools aren't connected in this CLI session. The cause is still unconfirmed. Next step is to get live observation (Claude in Chrome) or console diagnostics from the user.

### 2026-12-09: Lost session transcript investigated (no code change)

The previous work session couldn't be resumed. Here is what I found:
- The 0.0.19 work (file edits 18:16–18:20, worklog 18:20) lines up with session `f7ff789d…`, which has scratch dirs in /private/tmp/claude-501 from 18:05–18:20.
- That session has no transcript (.jsonl) anywhere: not in ~/.claude/projects, not in Claude Desktop's claude-code-sessions, not in the Trash. It also has no prompts in ~/.claude/history.jsonl and no entry in ~/.claude/sessions. So it looks like it was never written to disk, rather than deleted afterward. I don't know why.
- `8d5deb36…` (18:05) was a 5-second session whose only prompt was "exit". It is the "last session" recorded in ~/.claude.json, so /resume had nothing useful to show.
- No claude process for f7ff789d is still running.
This worklog is the only record of that session.

### 2026-12-09: Live check of 0.0.19 in Chrome (no code change)

Watched a fresh /feed/ load ("Recent" sort) through Claude in Chrome:
- Bars appear and work (e.g. "5 hidden posts · click to show"). No console errors.
- Idle: the counts stayed flat for 25s: 13 posts, 27 hidden elements, 3 bars, 4345 DOM nodes. Loading does not run away while idle in this test.
- Only 1 of the first 13 posts was visible; the other 12 were hidden (mostly likes/loves/promoted). The whole feed is shorter than the window: document scrollHeight is 1165 and there is no inner scroll container. So the user can't scroll, and LinkedIn never loads more. The feed is stuck, not crashing. This is a new problem the bars cause when nearly everything is filtered.
- JS heap was 380–445 MB right after load, which seems high. I didn't compare against a load with the extension off, so I don't know how much of that is LinkedIn's own.
- A promoted post (Google for Developers) was shown at first and was hidden a few seconds later. That's probably the header-retry classification reclassifying it, but I haven't confirmed that.
- The crash did not reproduce in this short test.
- Couldn't check seen-ID stability: `data-li-key` holds the category, not the ID, and chrome.storage isn't readable from the page.

### 2026-12-09: Crash reproduced and measured: JS heap runs out of memory (no code change)

Setup: a logger injected into the feed page took a sample every 2s and wrote it to localStorage. The user scrolled with their usual filters (Likes/Loves/Celebrates/Supports/Promoted/Suggested/Job recs/Recommended/Hiring off) until the tab crashed (about 153s). I read the log back from a robots.txt tab on the same origin.

| t (s) | posts in DOM | visible | bars | DOM nodes | imgs | JS heap (MB) |
|---|---|---|---|---|---|---|
| 2   | 18  | 6  | 3  | 5k  | 67   | 455  |
| 32  | 103 | 21 | 22 | 26k | 346  | 1480 |
| 62  | 198 | 39 | 47 | 50k | 675  | 2663 |
| 122 | 313 | 58 | 73 | 80k | 1078 | 3848 |
| 153 | 357 | 71 | 81 | 92k | 1231 | 4382 (limit 4396) → crash |

Conclusion: the crash is a V8 heap out-of-memory. The heap grows linearly at about 11–12 MB per post loaded and never drops, because LinkedIn keeps every loaded post. Only ~20% of posts were visible, so the user loaded about 5x as many posts as they actually saw. 357 posts in 2.5 minutes.

The extension's own code isn't a plausible source of GBs: its per-post state is in WeakMaps, the queue drains, and seenStore is tiny. Most likely the cause is LinkedIn's own per-post memory, multiplied by the filter making you load posts faster. Not yet confirmed: a baseline with the extension disabled (expect the same MB/post, just a slower climb). Mutation rate was normal (a few hundred per 2s), and loading did not run away while idle, so 0.0.19's bars did fix the original runaway, just not this.

Fix ideas (none decided): when the posts in the DOM pass a threshold (~250), show a "reload to continue" prompt. With the seen filter, a reload resumes where you left off. Stripping hidden posts' contents was rejected earlier because it breaks LinkedIn's code.

### 2026-12-09: Experiment: does emptying hidden posts free memory? No (no code change)

The user asked whether the "reload to continue" idea just hides seen posts and keeps the same memory problem. It does: hidden posts are still loaded, and after a reload LinkedIn starts from the top, so you hit the same ~350-post ceiling. That idea only prevents the crash. It doesn't get you any deeper into the feed. Not pursued for now.

Test, run live with mouse-wheel scrolling (scrollY stays 0, but the wheel drives loading):
- Loaded 103 posts. Heap was steady at 1358–1362 MB over 10s.
- Called `replaceChildren()` on all 85 hidden/bar posts, removing 20,689 of 26,447 DOM nodes (78%).
- Heap over the next 20s: 1424 → 1397 MB. No drop.
- Scrolled further to 128 posts: heap 1761 MB, still ~14 MB per new post.
- No console errors, the feed kept rendering and scrolling, and the bars still showed (bar text is CSS `::before`, so it survives emptying).

Conclusion: the ~12–14 MB/post isn't in the DOM. It's held in LinkedIn's JS: most likely the React fiber tree and the data/cache store, which still reference the posts. Removing elements frees nothing, so emptying hidden posts is rejected as a memory fix (and now for a measured reason, not just the earlier guess about breakage). The extension can't free LinkedIn's internal memory.

Still unconfirmed: whether the ~12 MB/post is all LinkedIn's (needs a baseline run with the extension disabled). If it is, the extension's only lever is how many posts get loaded per page view.

### 2026-12-09: Decided to stop refining the crash issue

The user decided not to pursue the extension-off baseline or a mitigation (the "reload to continue" banner or a load cap). Reason given: not much value in refining it further. The crash at ~350 loaded posts is accepted as a LinkedIn limitation. The 0.0.19 changes are still uncommitted; committing them hasn't been discussed.

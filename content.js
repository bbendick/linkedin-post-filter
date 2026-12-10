const FILTERS = [
  { key: "promoted",    label: "Promoted",            defaultShow: false, type: "label",    matches: ["Promoted"] },
  { key: "suggested",   label: "Suggested",           defaultShow: false, type: "label",    matches: ["Suggested"] },
  { key: "jobs",        label: "Job Recommendations", defaultShow: false, type: "label",    matches: ["Jobs recommended for you"] },
  { key: "recommended", label: "Recommended for You", defaultShow: false, type: "label",    matches: ["Recommended for you"] },
  { key: "hiring",      label: "See Who's Hiring",    defaultShow: false, type: "label",    matches: ["See who's hiring"] },
  { key: "likes",       label: "Likes",               defaultShow: true,  type: "activity", matches: ["likes this", "like this"] },
  { key: "loves",       label: "Loves",               defaultShow: true,  type: "activity", matches: ["loves this", "love this"] },
  { key: "celebrates",  label: "Celebrates",          defaultShow: true,  type: "activity", matches: ["celebrates this", "celebrate this"] },
  { key: "supports",    label: "Supports",            defaultShow: true,  type: "activity", matches: ["supports this"] },
  { key: "haha",        label: "Haha",                defaultShow: true,  type: "activity", matches: ["finds this funny"] },
  { key: "comments",    label: "Comments",             defaultShow: true,  type: "activity", matches: ["commented on this"] },
  { key: "reposts",    label: "Reposts",              defaultShow: true,  type: "activity", matches: ["reposted this"] },
  { key: "jobupdates", label: "Job Updates",          defaultShow: true,  type: "activity", matches: ["job update"] },
  { key: "insightful",  label: "Insightful",          defaultShow: true,  type: "activity", matches: ["finds this insightful"] },
  { key: "people",      label: "Posts from People",    defaultShow: true,  type: "people" },
  { key: "companies",   label: "Posts from Companies", defaultShow: true,  type: "companies" },
  { key: "groups",      label: "Posts from Groups",    defaultShow: true,  type: "groups" },
  { key: "seen",        label: "Previously Seen Posts", defaultShow: true, type: "seen" },
];

const FILTER_MAP = Object.fromEntries(FILTERS.map(f => [f.key, f]));

const POST_SEL = '[role="listitem"][componentkey]';
// Hidden posts are grouped into chunks of this size; each chunk shows as one bar.
// The bars give hidden posts some height, so LinkedIn's infinite scroll only loads
// as fast as you scroll instead of loading nonstop.
const BAR_CHUNK = 5;
const MAX_WRAP_DEPTH = 10;   // how far up to look for the data-display-contents boundary
const FLUSH_DELAY = 150;     // ms to wait before categorizing newly added posts
const MAX_ATTEMPTS = 8;      // flushes to wait for a post's header to render
const SEEN_KEY = "li-seen";
const SEEN_MAX_AGE = 45 * 24 * 60 * 60 * 1000;
const SEEN_MAX = 30000;
const SEEN_SAVE_DELAY = 5000;

// ---------- Filter settings ----------

let filterState = (() => {
  try { return JSON.parse(localStorage.getItem("li-filter-state") || "{}"); }
  catch { return {}; }
})();

function isShown(key) {
  return key in filterState ? filterState[key] : FILTER_MAP[key].defaultShow;
}

function updateFilter(key, value) {
  filterState[key] = value;
  localStorage.setItem("li-filter-state", JSON.stringify(filterState));
}

// ---------- Styles (hiding is done by CSS, not inline styles) ----------

const style = document.createElement("style");
style.textContent = `
  [data-li-hidden] { display: none !important; }
  [data-li-bar] {
    display: block !important;
    position: relative !important;
    height: 32px !important;
    min-height: 0 !important;
    overflow: hidden !important;
    cursor: pointer !important;
  }
  [data-li-bar] > * { display: none !important; }
  [data-li-bar]::before {
    content: attr(data-li-bar);
    position: absolute;
    inset: 4px 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font: 12px/1 -apple-system, system-ui, sans-serif;
    color: #666;
    background: rgba(0, 0, 0, 0.05);
    border-radius: 6px;
  }
  [data-li-bar]:hover::before { background: rgba(0, 0, 0, 0.09); }
`;
(document.head || document.documentElement).append(style);

// ---------- Categorizing ----------

function findLabelFilter(post) {
  for (const p of post.querySelectorAll("p")) {
    const text = p.innerText?.trim();
    if (!text) continue;
    for (const f of FILTERS) {
      if (f.type !== "label") continue;
      if (f.matches.some(m => text.toLowerCase().startsWith(m.toLowerCase()))) return f.key;
    }
  }
  return null;
}

function isBeforeHr(hr, el) {
  return !hr || !!(hr.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
}

// Check <a href> elements before the first <hr> to identify company/group/person posts.
function getAuthorType(post) {
  const firstHr = post.querySelector('hr[role="presentation"]');
  for (const a of post.querySelectorAll("a[href]")) {
    if (!isBeforeHr(firstHr, a)) continue;
    const href = a.getAttribute("href");
    if (/\/company\//.test(href)) return "companies";
    if (/\/groups\//.test(href)) return "groups";
    if (/\/in\//.test(href)) return "people";
  }
  return "people";
}

// Check <p> elements before the first <hr> to avoid matching post body text.
// When no <hr> exists (e.g. job updates), checks all <p> elements.
function getActivityFilter(post) {
  const firstHr = post.querySelector('hr[role="presentation"]');
  for (const p of post.querySelectorAll("p")) {
    if (!isBeforeHr(firstHr, p)) continue;
    const text = p.innerText?.trim().toLowerCase();
    if (!text) continue;
    for (const f of FILTERS) {
      if (f.type !== "activity") continue;
      if (f.matches.some(m => text.endsWith(m.toLowerCase()))) return f.key;
    }
  }
  return null;
}

function categorizePost(post) {
  return findLabelFilter(post) || getActivityFilter(post) || getAuthorType(post);
}

// A post is ready once its header has rendered. Categorizing before that would
// wrongly file it under "people".
function isReady(post) {
  return !!post.querySelector('hr[role="presentation"], a[href*="/in/"], a[href*="/company/"], a[href*="/groups/"]');
}

// ---------- Post IDs (for "previously seen") ----------

const URN_RE = /urn(?::|%3A)li(?::|%3A)(?:activity|share|ugcPost)(?::|%3A)\d+/i;

function normalizeUrn(s) {
  return s.replace(/%3A/gi, ":");
}

function hashString(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Prefer LinkedIn's activity URN. Fall back to author + start of the post body,
// which stays the same across reloads (unlike the "2d" timestamp in the header).
function getPostId(post) {
  let m = (post.getAttribute("componentkey") || "").match(URN_RE);
  if (m) return normalizeUrn(m[0]);
  for (const el of post.querySelectorAll('a[href*="urn"]')) {
    m = el.getAttribute("href").match(URN_RE);
    if (m) return normalizeUrn(m[0]);
  }

  const firstHr = post.querySelector('hr[role="presentation"]');
  if (!firstHr) return null;
  let author = "";
  for (const a of post.querySelectorAll("a[href]")) {
    if (!isBeforeHr(firstHr, a)) continue;
    const am = a.getAttribute("href").match(/\/(?:in|company|groups)\/[^/?#]+/);
    if (am) { author = am[0]; break; }
  }
  let body = "";
  for (const p of post.querySelectorAll("p")) {
    if (isBeforeHr(firstHr, p)) continue;
    body += " " + (p.innerText || "");
    if (body.length > 300) break;
  }
  body = body.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!author || body.length < 20) return null;
  return "fp:" + author + "|" + hashString(body);
}

// ---------- Seen-posts store ----------

let seenStore = {};          // id -> last seen timestamp (persisted)
let seenAtLoad = new Set();  // ids seen in earlier page loads; only these get hidden
let seenSaveTimer = null;

function storageSafe(fn) {
  try { fn(); } catch { /* extension was reloaded; this page's script is orphaned */ }
}

storageSafe(() => chrome.storage.local.get(SEEN_KEY, (res) => {
  const now = Date.now();
  const entries = Object.entries(res?.[SEEN_KEY] || {})
    .filter(([, t]) => now - t < SEEN_MAX_AGE)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SEEN_MAX);
  seenAtLoad = new Set(entries.map(([id]) => id));
  seenStore = { ...Object.fromEntries(entries), ...seenStore };
  layout();
}));

function markSeen(id) {
  seenStore[id] = Date.now();
  if (seenSaveTimer) return;
  seenSaveTimer = setTimeout(() => {
    seenSaveTimer = null;
    storageSafe(() => chrome.storage.local.set({ [SEEN_KEY]: seenStore }));
  }, SEEN_SAVE_DELAY);
}

function clearSeen() {
  seenStore = {};
  seenAtLoad = new Set();
  storageSafe(() => chrome.storage.local.remove(SEEN_KEY));
}

// ---------- Per-post state ----------

const infoMap = new WeakMap();   // post -> { key, id }
const modeMap = new WeakMap();   // post -> "shown" | "hidden" | "bar:<label>"
const revealed = new WeakSet();  // posts the user un-hid by clicking a bar
let barRuns = new WeakMap();     // bar post -> array of posts in its chunk

function isTopLevelPost(post) {
  return !post.parentElement?.closest(POST_SEL);
}

function isPostHidden(post, info) {
  if (revealed.has(post)) return false;
  if (!isShown(info.key)) return true;
  return !isShown("seen") && !!info.id && seenAtLoad.has(info.id);
}

// Wrapper elements between the post and the data-display-contents boundary.
// They must be hidden too, or they leave whitespace gaps. If the boundary isn't
// found nearby, return nothing rather than risk hiding the whole feed.
function wrappersOf(post) {
  const out = [];
  let el = post.parentElement;
  for (let i = 0; el && el !== document.body && i < MAX_WRAP_DEPTH; i++) {
    if (el.dataset.displayContents) return out;
    out.push(el);
    el = el.parentElement;
  }
  return [];
}

function setMode(post, mode) {
  if (modeMap.get(post) === mode) return;
  modeMap.set(post, mode);
  const hide = mode === "hidden";
  for (const el of [post, ...wrappersOf(post)]) el.toggleAttribute("data-li-hidden", hide);
  if (mode.startsWith("bar:")) post.setAttribute("data-li-bar", mode.slice(4));
  else post.removeAttribute("data-li-bar");
  if (mode !== "shown") post.querySelectorAll("video").forEach(v => { try { v.pause(); } catch {} });
}

// Walk all posts in feed order, hiding filtered ones and collapsing each chunk
// of consecutive hidden posts into a single bar.
function layout() {
  const runs = [];
  let run = null;
  barRuns = new WeakMap();
  for (const post of document.querySelectorAll(POST_SEL)) {
    if (!isTopLevelPost(post)) continue;
    const info = infoMap.get(post);
    if (!info || !isPostHidden(post, info)) {
      run = null;
      setMode(post, "shown");
      continue;
    }
    if (!run || run.length >= BAR_CHUNK) {
      run = [post];
      runs.push(run);
      barRuns.set(post, run);
    } else {
      run.push(post);
    }
  }
  for (const r of runs) {
    const label = `${r.length} hidden post${r.length > 1 ? "s" : ""} · click to show`;
    setMode(r[0], "bar:" + label);
    for (let i = 1; i < r.length; i++) setMode(r[i], "hidden");
  }
}

document.addEventListener("click", (e) => {
  const bar = e.target instanceof Element && e.target.closest("[data-li-bar]");
  if (!bar) return;
  e.preventDefault();
  e.stopPropagation();
  for (const p of barRuns.get(bar) || [bar]) revealed.add(p);
  layout();
}, true);

// ---------- "Seen" tracking ----------

const seenObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const post = e.target;
    const info = infoMap.get(post);
    if (!info?.id || modeMap.get(post) !== "shown") continue;
    const viewportH = e.rootBounds?.height || window.innerHeight;
    if (e.intersectionRatio < 0.5 && e.intersectionRect.height < viewportH * 0.5) continue;
    markSeen(info.id);
    seenObserver.unobserve(post);
  }
}, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1] });

// ---------- Batched processing of new posts ----------

const queue = new Map();  // post -> attempts so far
let flushTimer = null;

function enqueue(post) {
  if (infoMap.has(post) || queue.has(post) || !isTopLevelPost(post)) return;
  queue.set(post, 0);
  if (!flushTimer) flushTimer = setTimeout(flush, FLUSH_DELAY);
}

function flush() {
  flushTimer = null;
  // Read phase: all DOM reads happen together so the page lays out once per batch.
  const done = [];
  for (const [post, attempts] of queue) {
    if (!post.isConnected) { queue.delete(post); continue; }
    if (!isReady(post) && attempts < MAX_ATTEMPTS) { queue.set(post, attempts + 1); continue; }
    queue.delete(post);
    done.push([post, { key: categorizePost(post), id: getPostId(post) }]);
  }
  // Write phase.
  for (const [post, info] of done) {
    infoMap.set(post, info);
    post.dataset.liKey = info.key;
    seenObserver.observe(post);
  }
  if (done.length) layout();
  if (queue.size && !flushTimer) flushTimer = setTimeout(flush, FLUSH_DELAY);
}

const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches(POST_SEL)) { enqueue(node); continue; }
      if (node.closest(POST_SEL)) continue;  // something rendering inside a post
      if (node.firstElementChild) node.querySelectorAll(POST_SEL).forEach(enqueue);
    }
  }
});

document.querySelectorAll(POST_SEL).forEach(enqueue);
observer.observe(document.body, { childList: true, subtree: true });

// ---------- Popup messages ----------

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_STATE") {
    sendResponse({ state: filterState, seenCount: Object.keys(seenStore).length });
  } else if (msg.type === "SET_FILTER") {
    updateFilter(msg.key, msg.value);
    layout();
    sendResponse({ state: filterState, seenCount: Object.keys(seenStore).length });
  } else if (msg.type === "CLEAR_SEEN") {
    clearSeen();
    layout();
    sendResponse({ state: filterState, seenCount: 0 });
  }
});

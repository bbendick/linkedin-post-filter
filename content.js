const FILTERS = [
  { key: "promoted",    label: "Promoted",            defaultShow: false, type: "label",    matches: ["Promoted"] },
  { key: "suggested",   label: "Suggested",           defaultShow: false, type: "label",    matches: ["Suggested"] },
  { key: "jobs",        label: "Job Recommendations", defaultShow: false, type: "label",    matches: ["Jobs recommended for you"] },
  { key: "recommended", label: "Recommended for You", defaultShow: false, type: "label",    matches: ["Recommended for you"] },
  { key: "hiring",      label: "See Who's Hiring",    defaultShow: false, type: "label",    matches: ["See who's hiring"] },
  { key: "likes",       label: "Likes",               defaultShow: true,  type: "activity", matches: ["likes this", "like this"] },
  { key: "loves",       label: "Loves",               defaultShow: true,  type: "activity", matches: ["loves this", "love this"] },
  { key: "celebrates",  label: "Celebrates",          defaultShow: true,  type: "activity", matches: ["celebrates this"] },
  { key: "comments",   label: "Comments",            defaultShow: true,  type: "activity", matches: ["commented on this"] },
  { key: "reposts",    label: "Reposts",              defaultShow: true,  type: "activity", matches: ["reposted this"] },
  { key: "insightful",  label: "Insightful",          defaultShow: true,  type: "activity", matches: ["finds this insightful"] },
  { key: "people",      label: "Posts from People",   defaultShow: true,  type: "people" },
  { key: "groups",      label: "Posts from Groups",   defaultShow: true,  type: "groups" },
];

const FILTER_MAP = Object.fromEntries(FILTERS.map(f => [f.key, f]));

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

// Check <p> elements before the first <hr> to avoid matching post body text.
function getActivityFilter(postEl) {
  const firstHr = postEl.querySelector('hr[role="presentation"]');
  if (!firstHr) return null;
  for (const p of postEl.querySelectorAll("p")) {
    if (!(firstHr.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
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
  if (post.dataset.liKey) return post.dataset.liKey;

  const labelKey = findLabelFilter(post);
  if (labelKey) { post.dataset.liKey = labelKey; return labelKey; }

  const activityKey = getActivityFilter(post);
  if (activityKey) { post.dataset.liKey = activityKey; return activityKey; }

  // TODO: detect group posts
  post.dataset.liKey = "people";
  return "people";
}

function filterPost(post) {
  const key = categorizePost(post);
  post.style.display = isShown(key) ? "" : "none";
}

function filterAll() {
  document.querySelectorAll('[role="listitem"][componentkey]').forEach(filterPost);
}

filterAll();

const pendingPosts = new Set();

function scheduleFilter(post) {
  pendingPosts.add(post);
  setTimeout(() => {
    pendingPosts.delete(post);
    filterPost(post);
  }, 150);
}

const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.getAttribute("role") === "listitem" && node.hasAttribute("componentkey")) {
        if (!pendingPosts.has(node)) scheduleFilter(node);
        continue;
      }
      node.querySelectorAll('[role="listitem"][componentkey]').forEach((post) => {
        if (!pendingPosts.has(post)) scheduleFilter(post);
      });
    }
  }
});

observer.observe(document.body, { childList: true, subtree: true });

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_STATE") {
    sendResponse({ state: filterState });
  } else if (msg.type === "SET_FILTER") {
    updateFilter(msg.key, msg.value);
    filterAll();
    sendResponse({ state: filterState });
  }
});

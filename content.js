const SUPPRESSED_LABELS = ["Suggested", "Promoted", "Jobs recommended for you", "Recommended for you", "See who's hiring"];

const ACTIVITY_TYPES = [
  { label: "Likes",      matches: ["likes this", "like this"] },
  { label: "Loves",      matches: ["loves this", "love this"] },
  { label: "Celebrates", matches: ["celebrates this"] },
  { label: "Reposts",    matches: ["reposted this"] },
  { label: "Insightful", matches: ["finds this insightful"] },
];

let focusMode = localStorage.getItem("li-filter-focus") === "1";

function getAllowedTypes() {
  try { return JSON.parse(localStorage.getItem("li-filter-allowed") || "[]"); }
  catch { return []; }
}

function setAllowedTypes(types) {
  localStorage.setItem("li-filter-allowed", JSON.stringify(types));
}

function findPostRoot(el) {
  let cur = el.parentElement;
  while (cur && cur !== document.body) {
    if (cur.getAttribute("role") === "listitem" && cur.hasAttribute("componentkey")) return cur;
    cur = cur.parentElement;
  }
  return null;
}

// Activity posts (liked/commented/reposted by someone) have two <hr role="presentation">
// separators — one after the activity header, one before the action bar.
// Direct posts have only one (before the action bar).
function isActivityPost(postEl) {
  return postEl.querySelectorAll('hr[role="presentation"]').length > 1;
}

// Find which ACTIVITY_TYPE this post matches by checking <p> elements that appear
// before the first <hr> (i.e. in the activity header, not the post body).
function getActivityType(postEl) {
  const firstHr = postEl.querySelector('hr[role="presentation"]');
  if (!firstHr) return null;
  for (const p of postEl.querySelectorAll("p")) {
    if (!(firstHr.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
    const text = p.innerText?.trim().toLowerCase();
    if (!text) continue;
    for (const type of ACTIVITY_TYPES) {
      if (type.matches.some((m) => text.endsWith(m.toLowerCase()))) return type.label;
    }
  }
  return null;
}

function filterPost(post) {
  // Label-based suppression — always active
  if (!post.dataset.liLabel) {
    for (const p of post.querySelectorAll("p")) {
      const text = p.innerText?.trim();
      if (!text) continue;
      if (!SUPPRESSED_LABELS.some((l) => text.toLowerCase().startsWith(l.toLowerCase()))) continue;
      post.dataset.liLabel = "1";
      post.style.display = "none";
      console.debug("[li-filter] label suppressed:", text);
      break;
    }
  }
  if (post.dataset.liLabel) return;

  // Focus mode — suppress activity posts unless their type is allowed
  if (focusMode && isActivityPost(post)) {
    const type = getActivityType(post);
    const allowed = getAllowedTypes();
    if (!type || !allowed.includes(type)) {
      post.dataset.liFocus = "1";
      post.style.display = "none";
    } else if (post.dataset.liFocus) {
      delete post.dataset.liFocus;
      post.style.display = "";
    }
  } else if (!focusMode && post.dataset.liFocus) {
    delete post.dataset.liFocus;
    post.style.display = "";
  }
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
    sendResponse({ focusMode, allowedTypes: getAllowedTypes() });
  } else if (msg.type === "SET_FOCUS_MODE") {
    focusMode = msg.value;
    localStorage.setItem("li-filter-focus", focusMode ? "1" : "0");
    if (focusMode) {
      sendResponse({ focusMode, allowedTypes: getAllowedTypes() });
      window.location.reload();
    } else {
      filterAll();
      sendResponse({ focusMode, allowedTypes: getAllowedTypes() });
    }
  } else if (msg.type === "TOGGLE_TYPE") {
    const allowed = getAllowedTypes();
    const idx = allowed.indexOf(msg.label);
    if (msg.enabled && idx === -1) allowed.push(msg.label);
    if (!msg.enabled && idx !== -1) allowed.splice(idx, 1);
    setAllowedTypes(allowed);
    filterAll();
    sendResponse({ allowedTypes: allowed });
  }
});

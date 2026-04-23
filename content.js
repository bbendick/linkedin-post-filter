const SUPPRESSED_LABELS = ["Suggested", "Promoted", "Jobs recommended for you", "Recommended for you", "See who's hiring"];

let focusMode = localStorage.getItem("li-filter-focus") === "1";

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

function filterPost(post) {
  // Label-based suppression
  if (!post.dataset.liLabel) {
    post.querySelectorAll("p").forEach((p) => {
      const text = p.innerText?.trim();
      if (!text) return;
      if (!SUPPRESSED_LABELS.some((l) => text.toLowerCase().startsWith(l.toLowerCase()))) return;
      post.dataset.liLabel = "1";
      post.style.display = "none";
      console.debug("[li-filter] label suppressed:", text);
    });
  }

  // Focus mode suppression
  if (!post.dataset.liLabel) {
    if (focusMode && isActivityPost(post) && !post.dataset.liFocus) {
      post.dataset.liFocus = "1";
      post.style.display = "none";
    } else if (!focusMode && post.dataset.liFocus) {
      delete post.dataset.liFocus;
      post.style.display = "";
    }
  }
}

function filterAll() {
  document.querySelectorAll('[role="listitem"][componentkey]').forEach(filterPost);
}

// Initial pass
filterAll();

const pendingPosts = new Set();

function scheduleFilter(post) {
  pendingPosts.add(post);
  // Wait 150ms after the node appears so LinkedIn has time to finish hydrating
  // its content (labels, <hr> separators, etc.) before we inspect it.
  setTimeout(() => {
    pendingPosts.delete(post);
    filterPost(post);
  }, 150);
}

const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (!(node instanceof Element)) continue;

      // The added node itself might be a post card
      if (node.getAttribute("role") === "listitem" && node.hasAttribute("componentkey")) {
        if (!pendingPosts.has(node)) scheduleFilter(node);
        continue;
      }

      // Or it may contain post cards (e.g. a wrapper div was inserted)
      node.querySelectorAll('[role="listitem"][componentkey]').forEach((post) => {
        if (!pendingPosts.has(post)) scheduleFilter(post);
      });
    }
  }
});

observer.observe(document.body, { childList: true, subtree: true });

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_FOCUS_MODE") {
    sendResponse({ focusMode });
  } else if (msg.type === "SET_FOCUS_MODE") {
    focusMode = msg.value;
    localStorage.setItem("li-filter-focus", focusMode ? "1" : "0");
    if (focusMode) {
      window.location.reload();
    } else {
      filterAll();
    }
    sendResponse({ focusMode });
  }
});

const SUPPRESSED_LABELS = ["Suggested", "Promoted", "Jobs recommended for you", "Recommended for you", "See who's hiring"];

// Walk up the DOM from a matched label <p> to find the post card root.
// The card is the nearest ancestor [role="listitem"] with a componentkey.
function findPostRoot(labelEl) {
  let el = labelEl.parentElement;
  while (el && el !== document.body) {
    if (el.getAttribute("role") === "listitem" && el.hasAttribute("componentkey")) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

function filterPosts() {
  // Find every <p> in the feed whose visible text exactly matches a suppressed label.
  // We use innerText so hidden/aria text in nested spans doesn't pollute the match.
  document.querySelectorAll("p").forEach((p) => {
    const text = p.innerText?.trim();
    if (!text) return;
    if (!SUPPRESSED_LABELS.some((l) => text.toLowerCase().startsWith(l.toLowerCase()))) return;

    const root = findPostRoot(p);
    if (!root || root.dataset.liFiltered) return;

    root.dataset.liFiltered = "1";
    root.style.display = "none";
    console.debug("[li-filter] suppressed", text, root);
  });
}

filterPosts();

const observer = new MutationObserver(() => filterPosts());
observer.observe(document.body, { childList: true, subtree: true });

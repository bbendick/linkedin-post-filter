const FILTER_GROUPS = [
  [
    { key: "people",    label: "Posts from People",    defaultShow: true },
    { key: "companies", label: "Posts from Companies", defaultShow: true },
    { key: "groups",    label: "Posts from Groups",    defaultShow: true },
  ],
  [
    { key: "reposts",     label: "Reposts",             defaultShow: true },
    { key: "comments",    label: "Comments",            defaultShow: true },
    { key: "insightful",  label: "Insightful",          defaultShow: true },
    { key: "likes",       label: "Likes",               defaultShow: true },
    { key: "loves",       label: "Loves",               defaultShow: true },
    { key: "celebrates",  label: "Celebrates",          defaultShow: true },
    { key: "supports",    label: "Supports",            defaultShow: true },
    { key: "haha",        label: "Haha",                defaultShow: true },
  ],
  [
    { key: "jobupdates",  label: "Job Updates",         defaultShow: true },
    { key: "promoted",    label: "Promoted",            defaultShow: false },
    { key: "suggested",   label: "Suggested",           defaultShow: false },
    { key: "jobs",        label: "Job Recommendations", defaultShow: false },
    { key: "recommended", label: "Recommended for You", defaultShow: false },
    { key: "hiring",      label: "See Who's Hiring",    defaultShow: false },
  ],
];

const filterRows = document.getElementById("filterRows");
const checkboxes = {};

FILTER_GROUPS.forEach((group, groupIdx) => {
  if (groupIdx > 0) {
    filterRows.appendChild(document.createElement("hr"));
  }

  group.forEach(({ key, label, defaultShow }) => {
    const row = document.createElement("div");
    row.className = "filter-row";

    const switchLabel = document.createElement("label");
    switchLabel.className = "switch";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";

    const slider = document.createElement("span");
    slider.className = "slider";

    switchLabel.appendChild(checkbox);
    switchLabel.appendChild(slider);

    const span = document.createElement("span");
    span.className = "filter-label";
    span.textContent = label;

    checkbox.addEventListener("change", () => {
      chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
        chrome.tabs.sendMessage(tab.id, { type: "SET_FILTER", key, value: checkbox.checked }, (res) => {
          if (chrome.runtime.lastError || !res) return;
          checkbox.checked = key in res.state ? res.state[key] : defaultShow;
        });
      });
    });

    checkboxes[key] = { checkbox, defaultShow };
    row.appendChild(switchLabel);
    row.appendChild(span);
    filterRows.appendChild(row);
  });
});

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  chrome.tabs.sendMessage(tab.id, { type: "GET_STATE" }, (res) => {
    if (chrome.runtime.lastError || !res) return;
    for (const [key, { checkbox, defaultShow }] of Object.entries(checkboxes)) {
      checkbox.checked = key in res.state ? res.state[key] : defaultShow;
    }
  });
});

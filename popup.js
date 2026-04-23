const ACTIVITY_TYPES = ["Likes", "Loves", "Celebrates", "Reposts", "Insightful"];

const focusBtn = document.getElementById("focusToggle");
const typeList = document.getElementById("typeList");
const typeRows = document.getElementById("typeRows");

const typeCheckboxes = {};
ACTIVITY_TYPES.forEach((label) => {
  const row = document.createElement("div");
  row.className = "type-row";

  const switchLabel = document.createElement("label");
  switchLabel.className = "switch";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";

  const slider = document.createElement("span");
  slider.className = "slider";

  switchLabel.appendChild(checkbox);
  switchLabel.appendChild(slider);

  const span = document.createElement("span");
  span.className = "type-label";
  span.textContent = label;

  checkbox.addEventListener("change", () => {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_TYPE", label, enabled: checkbox.checked }, (res) => {
        if (chrome.runtime.lastError || !res) return;
        checkbox.checked = res.allowedTypes.includes(label);
      });
    });
  });

  typeCheckboxes[label] = checkbox;
  row.appendChild(switchLabel);
  row.appendChild(span);
  typeRows.appendChild(row);
});

function updateUI(focusMode, allowedTypes) {
  focusBtn.textContent = focusMode ? "Focus Mode: On" : "Focus Mode: Off";
  focusBtn.classList.toggle("active", focusMode);
  typeList.style.display = focusMode ? "block" : "none";
  ACTIVITY_TYPES.forEach((label) => {
    typeCheckboxes[label].checked = allowedTypes.includes(label);
  });
}

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  chrome.tabs.sendMessage(tab.id, { type: "GET_STATE" }, (res) => {
    if (chrome.runtime.lastError || !res) return;
    updateUI(res.focusMode, res.allowedTypes);
  });
});

focusBtn.addEventListener("click", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    const newMode = !focusBtn.classList.contains("active");
    chrome.tabs.sendMessage(tab.id, { type: "SET_FOCUS_MODE", value: newMode }, (res) => {
      if (chrome.runtime.lastError || !res) return;
      updateUI(res.focusMode, res.allowedTypes);
    });
  });
});

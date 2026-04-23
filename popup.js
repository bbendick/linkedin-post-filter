const btn = document.getElementById("focusToggle");

function updateButton(focusMode) {
  btn.textContent = focusMode ? "Focus Mode: On" : "Focus Mode: Off";
  btn.classList.toggle("active", focusMode);
}

chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  chrome.tabs.sendMessage(tab.id, { type: "GET_FOCUS_MODE" }, (res) => {
    if (chrome.runtime.lastError || !res) return;
    updateButton(res.focusMode);
  });
});

btn.addEventListener("click", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    const newMode = !btn.classList.contains("active");
    chrome.tabs.sendMessage(tab.id, { type: "SET_FOCUS_MODE", value: newMode }, (res) => {
      if (chrome.runtime.lastError || !res) return;
      updateButton(res.focusMode);
    });
  });
});

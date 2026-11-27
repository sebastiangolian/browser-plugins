chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

// The badge shows "ON" on tabs where the content script has active bindings.
chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender.tab?.id;
  if (message?.type !== "status" || tabId == null) return;

  const labels = Array.isArray(message.labels) ? message.labels : [];
  const active = labels.length > 0;
  const title = active ? `Mouse Keys: active here (${labels.join(", ")})` : "Mouse Keys: not active on this page";

  chrome.action.setBadgeText({ tabId, text: active ? "ON" : "" }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: "#16a34a" }).catch(() => {});
  chrome.action.setTitle({ tabId, title }).catch(() => {});
});

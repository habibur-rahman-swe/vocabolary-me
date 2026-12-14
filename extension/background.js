const MENU_ID = "add-to-bangla-vocab";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Add to Bangla Vocab",
      contexts: ["selection"]
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText || !tab?.id) {
    return;
  }

  const modalRequest = {
    type: "OPEN_VOCAB_MODAL",
    word: info.selectionText.trim(),
    articleUrl: info.pageUrl || tab.url || "",
    articleTitle: tab.title || ""
  };

  void openSaveModal(tab.id, modalRequest);
});

async function openSaveModal(tabId, modalRequest) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content/selection.js"]
    });
    await chrome.tabs.sendMessage(tabId, modalRequest);
  } catch (error) {
    console.error("Could not open the vocabulary modal on this page.", error);
  }
}

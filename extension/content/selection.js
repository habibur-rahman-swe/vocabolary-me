(() => {
  const SCRIPT_GUARD = "__banglaVocabBuilderSelectionLoaded";
  if (globalThis[SCRIPT_GUARD]) return;
  globalThis[SCRIPT_GUARD] = true;

  const HOST_ID = "bangla-vocab-builder-host";
  let host;
  let modalFrame;

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "OPEN_VOCAB_MODAL") {
      showSaveModal(message);
    }
  });

  function showSaveModal(details) {
    host?.remove();
    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;display:block;";

    const root = host.attachShadow({ mode: "closed" });
    const frame = document.createElement("iframe");
    frame.title = "Add a word to Bangla Vocab";
    frame.style.cssText = "display:block;width:100%;height:100%;border:0;";

    const url = new URL(chrome.runtime.getURL("content/modal.html"));
    url.searchParams.set("word", details.word || "");
    url.searchParams.set("articleUrl", details.articleUrl || "");
    url.searchParams.set("articleTitle", details.articleTitle || "");
    frame.src = url.href;
    modalFrame = frame;
    root.appendChild(frame);
    document.documentElement.appendChild(host);

    window.addEventListener("message", handleModalMessage);
  }

  function handleModalMessage(event) {
    if (event.source !== modalFrame?.contentWindow ||
        event.data?.type !== "CLOSE_VOCAB_MODAL") {
      return;
    }
    window.removeEventListener("message", handleModalMessage);
    host?.remove();
    host = null;
    modalFrame = null;
  }
})();

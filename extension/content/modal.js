import { getFileHandle } from "../lib/idb.js";
import { saveWord } from "../lib/storage.js";

const params = new URLSearchParams(window.location.search);
const details = {
  word: params.get("word") || "",
  articleUrl: params.get("articleUrl") || "",
  articleTitle: params.get("articleTitle") || ""
};

const form = document.querySelector("form");
const wordInput = document.querySelector("#word");
const articleUrlInput = document.querySelector("#article-url");
const meaningInput = document.querySelector("#meaning");
const error = document.querySelector(".error");
const saveButton = document.querySelector(".save");
let fileHandle;

wordInput.value = details.word;
articleUrlInput.value = details.articleUrl;
meaningInput.focus();

getFileHandle()
  .then((handle) => {
    fileHandle = handle;
  })
  .catch((loadError) => {
    error.textContent = `Could not load the storage file handle: ${loadError.message}`;
  });

document.querySelector(".cancel").addEventListener("click", closeModal);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const meaning = meaningInput.value.trim();
  if (!meaning) {
    meaningInput.setCustomValidity("Enter the Bangla meaning.");
    meaningInput.reportValidity();
    return;
  }
  meaningInput.setCustomValidity("");

  if (!fileHandle) {
    error.textContent = "Choose or reconnect the storage file in the extension popup, then try again.";
    return;
  }

  saveButton.disabled = true;
  error.textContent = "";
  try {
    const permission = await fileHandle.requestPermission({ mode: "readwrite" });
    if (permission !== "granted") {
      throw new Error("File access was not granted. Reconnect the storage file in the extension popup.");
    }

    await saveWord({
      word: details.word,
      meaning,
      articleUrl: details.articleUrl,
      articleTitle: details.articleTitle
    });
    showToast();
  } catch (saveError) {
    error.textContent = saveError instanceof Error
      ? saveError.message
      : "The word could not be saved.";
    saveButton.disabled = false;
  }
});

function showToast() {
  form.hidden = true;
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = "Word saved ✔";
  document.body.appendChild(toast);
  window.setTimeout(closeModal, 1000);
}

function closeModal() {
  window.parent.postMessage({ type: "CLOSE_VOCAB_MODAL" }, "*");
}

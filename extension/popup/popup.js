import {
  getStorageStatus,
  getWords,
  pickStorageFile,
  reconnectStorageFile
} from "../lib/storage.js";

const statusLabel = document.querySelector(".status-label");
const statusDot = document.querySelector(".status-dot");
const detail = document.querySelector(".storage-detail");
const storageError = document.querySelector(".storage-error");
const chooseButton = document.querySelector(".choose-file");
const reconnectButton = document.querySelector(".reconnect-file");
const count = document.querySelector(".word-count");
const notice = document.querySelector(".notice");

async function refresh() {
  try {
    const [words, status] = await Promise.all([getWords(), getStorageStatus()]);
    count.textContent = `${words.length} ${words.length === 1 ? "word" : "words"} saved`;
    statusLabel.textContent = status.connected ? "JSON file connected" : "JSON file not connected";
    statusDot.classList.toggle("connected", status.connected);
    detail.textContent = status.connected
      ? "Your words are written to the selected local JSON file and browser storage."
      : "Choose or reconnect a JSON file to enable durable saves.";
    storageError.textContent = status.connected ? "" : status.fileError;
    chooseButton.hidden = status.connected;
    reconnectButton.hidden = !status.configured || status.connected;
  } catch (error) {
    notice.textContent = error instanceof Error ? error.message : "Could not load saved words.";
  }
}

async function chooseFile(reconnect) {
  chooseButton.disabled = true;
  reconnectButton.disabled = true;
  notice.textContent = "";
  try {
    if (reconnect) await reconnectStorageFile();
    else await pickStorageFile();
    notice.style.color = "#146c5a";
    notice.textContent = "Storage file connected.";
    await refresh();
  } catch (error) {
    notice.style.color = "#b42318";
    notice.textContent = error instanceof Error ? error.message : "Could not connect the storage file.";
  } finally {
    chooseButton.disabled = false;
    reconnectButton.disabled = false;
  }
}

chooseButton.addEventListener("click", () => chooseFile(false));
reconnectButton.addEventListener("click", () => chooseFile(true));
document.querySelector(".open-challenge").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard/dashboard.html") });
});

refresh();

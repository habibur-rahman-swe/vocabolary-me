import {
  chooseJsonFile,
  getFilePermission,
  readWordsFromFile,
  writeWordsToFile
} from "./file-store.js";
import { getFileHandle, setFileHandle } from "./idb.js";

const WORDS_KEY = "words";

function isWordRecord(value) {
  return value && typeof value.id === "string" && typeof value.word === "string" &&
    typeof value.meaning === "string" && typeof value.articleUrl === "string" &&
    typeof value.articleTitle === "string" && typeof value.createdAt === "string";
}

function validateWords(words) {
  if (!Array.isArray(words) || !words.every(isWordRecord)) {
    throw new Error("The storage file contains an invalid word list.");
  }
  return words;
}

async function getMirrorWords() {
  const result = await chrome.storage.local.get(WORDS_KEY);
  const words = result[WORDS_KEY] ?? [];
  return validateWords(words);
}

async function setMirrorWords(words) {
  await chrome.storage.local.set({ [WORDS_KEY]: words });
}

async function getReadableFileWords(handle) {
  if (await getFilePermission(handle, "read") !== "granted") return null;
  return validateWords(await readWordsFromFile(handle));
}

export async function getWords() {
  let handle;
  try {
    handle = await getFileHandle();
    if (handle) {
      const fileWords = await getReadableFileWords(handle);
      if (fileWords) {
        await setMirrorWords(fileWords);
        return fileWords;
      }
    }
  } catch {
    // A missing, inaccessible, or malformed file falls back to the local safety copy.
  }
  return getMirrorWords();
}

async function getWritableHandle() {
  let handle;
  try {
    handle = await getFileHandle();
  } catch (error) {
    throw new Error(`Could not access the storage-file handle: ${error.message}`);
  }
  if (!handle) {
    throw new Error("Choose a storage file in the extension popup or dashboard before saving words.");
  }
  return handle;
}

async function persistWords(words) {
  const handle = await getWritableHandle();
  await writeWordsToFile(handle, words);
  await setMirrorWords(words);
}

function makeId() {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function saveWord(wordObj) {
  if (!wordObj || typeof wordObj.word !== "string" ||
      typeof wordObj.meaning !== "string" || !wordObj.word.trim() ||
      !wordObj.meaning.trim()) {
    throw new Error("Both the English word and Bangla meaning are required.");
  }

  const words = await getWords();
  const word = {
    id: makeId(),
    word: wordObj.word.trim(),
    meaning: wordObj.meaning.trim(),
    articleUrl: typeof wordObj.articleUrl === "string" ? wordObj.articleUrl : "",
    articleTitle: typeof wordObj.articleTitle === "string" ? wordObj.articleTitle : "",
    createdAt: new Date().toISOString()
  };
  await persistWords([...words, word]);
  return word;
}

export async function deleteWord(id) {
  if (typeof id !== "string" || !id) {
    throw new Error("A valid word ID is required.");
  }
  const words = await getWords();
  const updatedWords = words.filter((word) => word.id !== id);
  if (updatedWords.length === words.length) return words;
  await persistWords(updatedWords);
  return updatedWords;
}

export async function deleteAllWords() {
  await persistWords([]);
  return [];
}

export async function pickStorageFile() {
  const words = await getWords();
  const handle = await chooseJsonFile();
  await writeWordsToFile(handle, words);
  await setFileHandle(handle);
  await setMirrorWords(words);
  return words;
}

export async function reconnectStorageFile() {
  const fallbackWords = await getMirrorWords();
  const handle = await getFileHandle();
  if (handle && typeof handle.requestPermission === "function") {
    try {
      const permission = await handle.requestPermission({ mode: "readwrite" });
      if (permission === "granted") {
        try {
          const currentWords = await getReadableFileWords(handle);
          if (currentWords) {
            await setMirrorWords(currentWords);
            return currentWords;
          }
        } catch {
          // A moved or malformed file can be replaced using the picker below.
        }
        await writeWordsToFile(handle, fallbackWords);
        await setMirrorWords(fallbackWords);
        return fallbackWords;
      }
    } catch {
      // Permission cannot be restored for this handle; offer a replacement file.
    }
  }
  return pickStorageFile();
}

export async function getStorageStatus() {
  let handle = null;
  let permission = "denied";
  let fileError = "";
  try {
    handle = await getFileHandle();
    if (handle) {
      permission = await getFilePermission(handle, "readwrite");
      if (permission === "granted") {
        await getReadableFileWords(handle);
      } else {
        fileError = "Storage file permission needs reconnecting.";
      }
    } else {
      fileError = "No storage file has been chosen yet.";
    }
  } catch (error) {
    fileError = error instanceof Error ? error.message : "Storage file is unavailable.";
  }
  return { configured: Boolean(handle), connected: Boolean(handle && permission === "granted" && !fileError), fileError };
}

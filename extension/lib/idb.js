const DATABASE_NAME = "bangla-vocab-builder";
const DATABASE_VERSION = 2;
const STORE_NAME = "settings";
const SCORE_STORE_NAME = "daily-score";
const HANDLE_KEY = "storage-file-handle";
const SCORE_KEY = "score";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
      if (!request.result.objectStoreNames.contains(SCORE_STORE_NAME)) {
        request.result.createObjectStore(SCORE_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error || new Error("Could not open IndexedDB."));
    request.onblocked = () => reject(new Error("The vocabulary database is blocked by another tab."));
  });
}

async function withStore(mode, operation) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    let request;
    try {
      request = operation(store);
    } catch (error) {
      database.close();
      reject(error);
      return;
    }

    transaction.oncomplete = () => {
      database.close();
      resolve(request?.result);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || request?.error || new Error("IndexedDB operation failed."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("IndexedDB operation was aborted."));
    };
  });
}

export function getFileHandle() {
  return withStore("readonly", (store) => store.get(HANDLE_KEY));
}

export function setFileHandle(handle) {
  return withStore("readwrite", (store) => store.put(handle, HANDLE_KEY));
}

function updateScoreRecord(operation) {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(SCORE_STORE_NAME, "readwrite");
    const store = transaction.objectStore(SCORE_STORE_NAME);
    const request = store.get(SCORE_KEY);
    let result;
    let operationError;

    request.onsuccess = () => {
      try {
        result = operation(request.result, store);
      } catch (error) {
        operationError = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(result);
    };
    transaction.onerror = () => {
      database.close();
      reject(operationError || transaction.error || new Error("Could not update the daily score."));
    };
    transaction.onabort = () => {
      database.close();
      reject(operationError || transaction.error || new Error("Daily score update was aborted."));
    };
  }));
}

export function getOrInitializeDailyScore(date, fallbackScore = null) {
  return updateScoreRecord((saved, store) => {
    if (saved?.date === date && Number.isInteger(saved.score)) {
      return saved;
    }

    const score = saved
      ? 0
      : (Number.isInteger(fallbackScore) ? fallbackScore : 0);
    const state = { date, score };
    store.put(state, SCORE_KEY);
    return state;
  });
}

export function adjustDailyScore(date, delta) {
  return updateScoreRecord((saved, store) => {
    const score = saved?.date === date && Number.isInteger(saved.score)
      ? saved.score
      : 0;
    const state = { date, score: score + delta };
    store.put(state, SCORE_KEY);
    return state;
  });
}

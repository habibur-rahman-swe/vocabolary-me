const DATABASE_NAME = "bangla-vocab-builder";
const DATABASE_VERSION = 1;
const STORE_NAME = "settings";
const HANDLE_KEY = "storage-file-handle";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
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

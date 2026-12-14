export async function getFilePermission(handle, mode = "read") {
  if (!handle || typeof handle.queryPermission !== "function") return "denied";
  return handle.queryPermission({ mode });
}

export async function readWordsFromFile(handle) {
  const permission = await getFilePermission(handle, "read");
  if (permission !== "granted") {
    throw new Error("File access is not currently granted.");
  }
  const file = await handle.getFile();
  const contents = await file.text();
  const data = JSON.parse(contents);
  if (data?.version !== 1 || !Array.isArray(data.words)) {
    throw new Error("The selected JSON file has an unsupported vocabulary format.");
  }
  return data.words;
}

export async function writeWordsToFile(handle, words) {
  let writable;
  try {
    writable = await handle.createWritable();
    await writable.write(JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      words
    }, null, 2));
    await writable.close();
  } catch (error) {
    if (writable) {
      try {
        await writable.abort();
      } catch {
        // Preserve the original file-write error.
      }
    }
    const reason = error instanceof Error ? error.message : "The browser denied the file write.";
    throw new Error(`Could not write to the JSON storage file. ${reason} Reconnect the storage file from the extension popup, then try saving again.`);
  }
}

export async function chooseJsonFile() {
  if (typeof window.showSaveFilePicker !== "function") {
    throw new Error("This browser does not support the File System Access API. Use a current version of Chrome.");
  }
  return window.showSaveFilePicker({
    suggestedName: "bangla-vocab.json",
    types: [{
      description: "JSON file",
      accept: { "application/json": [".json"] }
    }]
  });
}

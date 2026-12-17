import {
  deleteAllWords,
  deleteWord,
  getStorageStatus,
  getWords,
  pickStorageFile,
  reconnectStorageFile
} from "../lib/storage.js";
import {
  adjustDailyScore,
  getOrInitializeDailyScore
} from "../lib/idb.js";

let words = [];
let currentQuestion = null;
let answered = false;
let dailyScore = 0;
let dailyScoreDate = "";

const challengePanel = document.querySelector(".challenge-panel");
const allWordsPanel = document.querySelector(".all-words-panel");
const emptyState = document.querySelector(".empty-state");
const challengeContent = document.querySelector(".challenge-content");
const resultPanel = document.querySelector(".answer-result");
const notice = document.querySelector(".notice");
const wordList = document.querySelector(".word-list");
const chooseButton = document.querySelector(".choose-file");
const reconnectButton = document.querySelector(".reconnect-file");
const speakButton = document.querySelector(".speak-word");
let activeUtterance = null;

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => switchTab(tab.dataset.tab));
});

document.querySelector(".brand").addEventListener("click", (event) => event.preventDefault());
document.querySelectorAll(".answer-choice").forEach((button) => {
  button.addEventListener("click", () => checkAnswer(button.dataset.answer === "true"));
});
speakButton.addEventListener("click", pronounceWord);
document.querySelector(".next-question").addEventListener("click", nextQuestion);
document.querySelector(".delete-all").addEventListener("click", removeAllWords);
chooseButton.addEventListener("click", () => connectFile(false));
reconnectButton.addEventListener("click", () => connectFile(true));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.words) refresh();
  if (changes.dailyScore || changes.dailyScoreDate) {
    loadDailyScore().catch(showNotice);
  }
});

async function refresh() {
  try {
    await loadDailyScore();
    words = await getWords();
    document.querySelector(".total-count").textContent = `${words.length} ${words.length === 1 ? "word" : "words"}`;
    renderWordList();
    renderChallenge();
    await refreshStorageStatus();
  } catch (error) {
    showNotice(error);
  }
}

async function loadDailyScore() {
  const today = getLocalDateKey();
  const saved = await chrome.storage.local.get(["dailyScore", "dailyScoreDate"]);
  const fallbackScore = saved.dailyScoreDate === today && Number.isInteger(saved.dailyScore)
    ? saved.dailyScore
    : null;
  const state = await getOrInitializeDailyScore(today, fallbackScore);
  dailyScoreDate = state.date;
  dailyScore = state.score;
  await chrome.storage.local.set({ dailyScore, dailyScoreDate });
  renderDailyScore();
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderDailyScore() {
  document.querySelector(".daily-score").textContent = `Today’s score: ${dailyScore}`;
}

function showScoreChange(correct) {
  const change = document.querySelector(".score-change");
  change.textContent = correct ? "+1 point" : "−1 point";
  change.classList.toggle("positive", correct);
  change.classList.toggle("negative", !correct);
  change.hidden = false;
  change.classList.remove("score-change-pop");
  void change.offsetWidth;
  change.classList.add("score-change-pop");
}

function scheduleDailyReset() {
  const nextReset = new Date();
  nextReset.setHours(24, 0, 1, 0);
  window.setTimeout(async () => {
    try {
      await loadDailyScore();
    } catch (error) {
      showNotice(error);
    }
    scheduleDailyReset();
  }, Math.max(1000, nextReset.getTime() - Date.now()));
}

async function refreshStorageStatus() {
  const status = await getStorageStatus();
  document.querySelector(".storage-status").textContent = status.connected
    ? "JSON file connected"
    : status.fileError;
  chooseButton.hidden = status.connected;
  reconnectButton.hidden = !status.configured || status.connected;
}

function switchTab(tabName) {
  const showChallenge = tabName === "challenge";
  challengePanel.hidden = !showChallenge;
  allWordsPanel.hidden = showChallenge;
  document.querySelectorAll(".tab").forEach((tab) => {
    const selected = tab.dataset.tab === tabName;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
  });
}

function renderChallenge() {
  const hasWords = words.length > 0;
  emptyState.hidden = hasWords;
  challengeContent.hidden = !hasWords;
  if (hasWords && !currentQuestion) nextQuestion();
  if (!hasWords) currentQuestion = null;
}

function nextQuestion() {
  if (!words.length) {
    renderChallenge();
    return;
  }
  const wordEntry = words[Math.floor(Math.random() * words.length)];
  const meaningEntry = words[Math.floor(Math.random() * words.length)];
  currentQuestion = {
    wordEntry,
    meaningEntry,
    isTrue: wordEntry.id === meaningEntry.id
  };
  answered = false;
  resultPanel.hidden = true;
  resultPanel.className = "answer-result";
  document.querySelector(".next-question").hidden = true;
  document.querySelectorAll(".answer-choice").forEach((button) => {
    button.disabled = false;
  });
  document.querySelector(".question-word").textContent = wordEntry.word;
  document.querySelector(".question-meaning").textContent = meaningEntry.meaning;
}

async function checkAnswer(answer) {
  if (!currentQuestion || answered) return;

  const correct = answer === currentQuestion.isTrue;
  answered = true;
  document.querySelectorAll(".answer-choice").forEach((button) => {
    button.disabled = true;
  });
  try {
    await updateDailyScore(correct);
  } catch (error) {
    showNotice(error);
  }

  resultPanel.hidden = false;
  resultPanel.classList.add(correct ? "correct" : "incorrect");
  document.querySelector(".result-heading").textContent = correct ? "Correct!" : "Not quite";
  const correctPair = `${currentQuestion.wordEntry.word} → ${currentQuestion.wordEntry.meaning}`;
  document.querySelector(".correct-answer").textContent = currentQuestion.isTrue
    ? `This is a correct match: ${correctPair}`
    : `The correct meaning for “${currentQuestion.wordEntry.word}” is “${currentQuestion.wordEntry.meaning}”.`;

  const link = document.querySelector(".article-link");
  const safeUrl = getSafeArticleUrl(currentQuestion.wordEntry.articleUrl);
  if (safeUrl) {
    link.href = safeUrl;
    link.hidden = false;
    link.textContent = currentQuestion.wordEntry.articleTitle
      ? `Read where you found this: ${currentQuestion.wordEntry.articleTitle} ↗`
      : "Read where you found this ↗";
  } else {
    link.removeAttribute("href");
    link.hidden = true;
  }
  document.querySelector(".next-question").hidden = false;
}

async function updateDailyScore(correct) {
  const today = getLocalDateKey();
  const delta = correct ? 1 : -1;
  const previousDate = dailyScoreDate;
  const previousScore = dailyScore;
  dailyScoreDate = today;
  dailyScore = previousDate === today ? previousScore + delta : delta;
  renderDailyScore();
  showScoreChange(correct);
  let state;
  try {
    state = await adjustDailyScore(today, delta);
  } catch (error) {
    dailyScoreDate = previousDate;
    dailyScore = previousScore;
    renderDailyScore();
    throw error;
  }
  dailyScoreDate = state.date;
  dailyScore = state.score;
  renderDailyScore();
  await chrome.storage.local.set({ dailyScore, dailyScoreDate });
}

function pronounceWord() {
  const word = currentQuestion?.wordEntry.word;
  if (!word) return;
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    showNotice(new Error("Speech playback is not available in this browser."));
    return;
  }

  activeUtterance = null;
  setSpeaking(false);
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(word);
  const englishVoice = chooseEnglishVoice(window.speechSynthesis.getVoices());
  utterance.lang = englishVoice?.lang || "en-US";
  utterance.rate = 0.9;
  if (englishVoice) utterance.voice = englishVoice;
  activeUtterance = utterance;
  utterance.onstart = () => {
    if (activeUtterance === utterance) setSpeaking(true);
  };
  utterance.onend = () => finishSpeaking(utterance);
  utterance.onerror = (event) => {
    if (finishSpeaking(utterance) && event.error !== "canceled") {
      showNotice(new Error("The browser could not play this pronunciation."));
    }
  };
  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    finishSpeaking(utterance);
    showNotice(new Error("The browser could not play this pronunciation."));
  }
}

function finishSpeaking(utterance) {
  if (activeUtterance !== utterance) return false;
  activeUtterance = null;
  setSpeaking(false);
  return true;
}

function setSpeaking(speaking) {
  speakButton.classList.toggle("speaking", speaking);
  speakButton.setAttribute(
    "aria-label",
    speaking ? "Pronouncing the English word" : "Hear the English word"
  );
}

function chooseEnglishVoice(voices) {
  const englishVoices = voices.filter((voice) => /^en(-|_|$)/i.test(voice.lang));
  const qualityScore = (voice) => {
    const name = voice.name.toLowerCase();
    if (/natural|neural|premium/.test(name)) return 3;
    if (name.includes("google")) return 2;
    return 1;
  };

  return englishVoices.sort((left, right) =>
    qualityScore(right) - qualityScore(left) ||
    Number(right.default) - Number(left.default) ||
    left.name.localeCompare(right.name)
  )[0];
}

function renderWordList() {
  wordList.replaceChildren();
  document.querySelector(".list-empty").hidden = words.length > 0;
  document.querySelector(".delete-all").disabled = words.length === 0;

  for (const word of words) {
    const row = document.createElement("article");
    row.className = "word-row";
    const details = document.createElement("div");
    const wordText = document.createElement("p");
    wordText.className = "word-text";
    wordText.textContent = word.word;
    const meaning = document.createElement("p");
    meaning.className = "meaning-text";
    meaning.textContent = word.meaning;
    details.append(wordText, meaning);

    const sourceUrl = getSafeArticleUrl(word.articleUrl);
    if (sourceUrl) {
      const source = document.createElement("a");
      source.className = "source-link";
      source.href = sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.textContent = word.articleTitle || word.articleUrl;
      details.append(source);
    } else {
      const source = document.createElement("span");
      source.className = "source-label";
      source.textContent = word.articleTitle || word.articleUrl || "No article URL";
      details.append(source);
    }

    const removeButton = document.createElement("button");
    removeButton.className = "danger delete-word";
    removeButton.type = "button";
    removeButton.textContent = "Delete";
    removeButton.addEventListener("click", () => removeOneWord(word.id));
    row.append(details, removeButton);
    wordList.append(row);
  }
}

async function removeOneWord(id) {
  setNotice("");
  try {
    words = await deleteWord(id);
    if (currentQuestion?.wordEntry.id === id || currentQuestion?.meaningEntry.id === id) {
      currentQuestion = null;
    }
    await refresh();
  } catch (error) {
    showNotice(error);
  }
}

async function removeAllWords() {
  if (!words.length || !window.confirm(`Delete all ${words.length} saved words? This cannot be undone.`)) return;
  const button = document.querySelector(".delete-all");
  button.disabled = true;
  setNotice("");
  try {
    words = await deleteAllWords();
    currentQuestion = null;
    await refresh();
  } catch (error) {
    showNotice(error);
  } finally {
    button.disabled = false;
  }
}

async function connectFile(reconnect) {
  chooseButton.disabled = true;
  reconnectButton.disabled = true;
  setNotice("");
  try {
    if (reconnect) await reconnectStorageFile();
    else await pickStorageFile();
    await refresh();
  } catch (error) {
    showNotice(error);
  } finally {
    chooseButton.disabled = false;
    reconnectButton.disabled = false;
  }
}

function getSafeArticleUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function setNotice(text) {
  notice.textContent = text;
  notice.style.color = "#b42318";
}

function showNotice(error) {
  setNotice(error instanceof Error ? error.message : "The requested operation failed.");
}

refresh();
scheduleDailyReset();

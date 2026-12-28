let subtitles = [];
let lastImportDiagnostics = { totalBlocks: 0, skippedBlocks: 0 };
const fileInput = document.getElementById("fileInput");
const subtitleList = document.getElementById("subtitleList");
const statusText = document.getElementById("status");


// Version 0.9 project history and local recovery.
const undoButton = document.getElementById("undoButton");
const redoButton = document.getElementById("redoButton");
const saveProjectButton = document.getElementById("saveProjectButton");
const projectInput = document.getElementById("projectInput");
const autosaveStatus = document.getElementById("autosaveStatus");
const PROJECT_STORAGE_KEY = "somaliSubtitleToolkit.autosave.v1";
const MAX_HISTORY_STEPS = 100;
let undoStack = [];
let redoStack = [];
let autosaveTimer = null;

function makeSubtitleSnapshot() {
  return JSON.stringify(subtitles.map(sub => ({
    start: String(sub.start ?? ""),
    end: String(sub.end ?? ""),
    text: String(sub.text ?? "")
  })));
}

function updateHistoryButtons() {
  undoButton.disabled = undoStack.length === 0;
  redoButton.disabled = redoStack.length === 0;
}

function pushUndoSnapshot(snapshot) {
  if (typeof snapshot !== "string") snapshot = makeSubtitleSnapshot();
  if (undoStack[undoStack.length - 1] !== snapshot) undoStack.push(snapshot);
  if (undoStack.length > MAX_HISTORY_STEPS) undoStack.shift();
  redoStack = [];
  updateHistoryButtons();
}

function recordUndo() {
  pushUndoSnapshot(makeSubtitleSnapshot());
}

function restoreSubtitleSnapshot(snapshot) {
  const parsed = JSON.parse(snapshot);
  if (!Array.isArray(parsed)) throw new Error("Invalid history snapshot.");
  subtitles = parsed.map(sub => ({
    start: String(sub.start ?? ""),
    end: String(sub.end ?? ""),
    text: String(sub.text ?? "")
  }));
  renderSubtitles();
  renderTimeline();
  updateVideoSubtitle();
  scheduleAutosave();
}

function undoEdit() {
  if (!undoStack.length) return;
  redoStack.push(makeSubtitleSnapshot());
  const previous = undoStack.pop();
  restoreSubtitleSnapshot(previous);
  updateHistoryButtons();
  statusText.textContent = "Last subtitle edit undone.";
}

function redoEdit() {
  if (!redoStack.length) return;
  undoStack.push(makeSubtitleSnapshot());
  const next = redoStack.pop();
  restoreSubtitleSnapshot(next);
  updateHistoryButtons();
  statusText.textContent = "Subtitle edit restored.";
}

function collectProjectData() {
  return {
    app: "Somali Subtitle Toolkit",
    schemaVersion: 1,
    savedAt: new Date().toISOString(),
    subtitles: subtitles.map(sub => ({
      start: String(sub.start ?? ""),
      end: String(sub.end ?? ""),
      text: String(sub.text ?? "")
    })),
    style: readCurrentStyleSettings(),
    quality: {
      maxCharsPerLine: document.getElementById("qaMaxChars").value,
      maxLines: document.getElementById("qaMaxLines").value,
      maxCPS: document.getElementById("qaMaxCPS").value,
      minDuration: document.getElementById("qaMinDuration").value
    },
    timelineZoom: PIXELS_PER_SECOND
  };
}

function setAutosaveMessage(message, state = "") {
  autosaveStatus.textContent = message;
  autosaveStatus.classList.remove("saved", "error");
  if (state) autosaveStatus.classList.add(state);
}

function saveAutosaveNow() {
  try {
    localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(collectProjectData()));
    setAutosaveMessage("Saved in this browser", "saved");
  } catch (error) {
    console.warn("Autosave unavailable:", error);
    setAutosaveMessage("Autosave unavailable", "error");
  }
}

function scheduleAutosave() {
  if (typeof localStorage === "undefined") return;
  setAutosaveMessage("Saving…");
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveAutosaveNow, 500);
}

function applyProjectData(data, sourceLabel = "Project") {
  if (!data || !Array.isArray(data.subtitles)) {
    throw new Error("This file is not a valid Somali Subtitle Toolkit project.");
  }
  if (data.subtitles.length > 10000) {
    throw new Error("This project contains too many subtitle entries.");
  }

  subtitles = data.subtitles.map(sub => ({
    start: String(sub?.start ?? ""),
    end: String(sub?.end ?? ""),
    text: String(sub?.text ?? "")
  }));

  if (data.style && typeof data.style === "object") {
    applyStyleSettings(data.style);
  }
  if (data.quality && typeof data.quality === "object") {
    const qualityMap = {
      maxCharsPerLine: "qaMaxChars",
      maxLines: "qaMaxLines",
      maxCPS: "qaMaxCPS",
      minDuration: "qaMinDuration"
    };
    Object.entries(qualityMap).forEach(([key, id]) => {
      if (data.quality[key] !== undefined) {
        document.getElementById(id).value = data.quality[key];
      }
    });
  }
  if (Number.isFinite(Number(data.timelineZoom))) {
    PIXELS_PER_SECOND = Math.min(200, Math.max(20, Number(data.timelineZoom)));
    timelineZoom.value = PIXELS_PER_SECOND;
    timelineZoomValue.textContent = PIXELS_PER_SECOND + " px/s";
  }

  lastImportDiagnostics = { totalBlocks: 0, skippedBlocks: 0 };
  undoStack = [];
  redoStack = [];
  updateHistoryButtons();
  renderSubtitles();
  renderTimeline();
  updateVideoSubtitle();
  document.getElementById("validationReport").innerHTML = "";
  statusText.textContent = sourceLabel + " loaded: " + subtitles.length + " subtitle(s). Re-upload your video if you need preview playback.";
  scheduleAutosave();
}

function saveProjectFile() {
  const data = collectProjectData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "somali-subtitle-project.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  statusText.textContent = "Project file exported. Keep the JSON file with your project assets.";
}

projectInput.addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    applyProjectData(data, file.name);
  } catch (error) {
    alert("Could not open project: " + error.message);
  } finally {
    projectInput.value = "";
  }
});

undoButton.addEventListener("click", undoEdit);
redoButton.addEventListener("click", redoEdit);
saveProjectButton.addEventListener("click", saveProjectFile);

function restoreAutosaveIfAvailable() {
  try {
    const saved = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (!saved) return;
    const data = JSON.parse(saved);
    if (!data || !Array.isArray(data.subtitles) || data.subtitles.length === 0) return;
    applyProjectData(data, "Recovered autosave");
    setAutosaveMessage("Recovered from this browser", "saved");
  } catch (error) {
    console.warn("Could not recover autosave:", error);
    setAutosaveMessage("Autosave could not be recovered", "error");
  }
}

function toMilliseconds(time) {
  if (typeof time !== "string") return NaN;
  const match = time.trim().match(/^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/);
  if (!match) return NaN;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const milliseconds = Number(match[4]);
  return ((hours * 3600 + minutes * 60 + seconds) * 1000) + milliseconds;
}

fileInput.addEventListener("change", async function(event) {
	const file = event.target.files[0];
	if (!file) return;
  const content = (await file.text()).replace(/^\uFEFF/, "");
  const blocks = content.trim()
    ? content.trim().split(/\r?\n\s*\r?\n/).filter(block => block.trim())
    : [];
  recordUndo();
  subtitles = [];
  let skippedBlocks = 0;
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const timeLine = lines.find(line => line.includes("-->"));
    if (!timeLine) {
      skippedBlocks++;
      continue;
    }
    const parts = timeLine.split("-->");
    if (parts.length !== 2) {
      skippedBlocks++;
      continue;
    }
    const start = parts[0].trim();
    const end = parts[1].trim();
    const timeIndex = lines.indexOf(timeLine);
    const text = lines.slice(timeIndex + 1).join("\n");
    // Keep malformed timestamps so the quality checker can identify them.
    subtitles.push({ start, end, text });
  }
  lastImportDiagnostics = { totalBlocks: blocks.length, skippedBlocks };
  renderSubtitles();
	renderTimeline();
	updateVideoSubtitle();
	statusText.textContent = file.name + " · " + subtitles.length + " subtitles loaded" + (skippedBlocks ? " · " + skippedBlocks + " block(s) skipped" : "") + ".";
});

function renderSubtitles() {
	subtitleList.innerHTML = "";
	if (subtitles.length === 0) {
		subtitleList.innerHTML = '<div class="empty">No subtitles available.</div>';
    scheduleAutosave();
		return;
	}
	subtitles.forEach((sub, index) => {
		const card = document.createElement("div");
		card.className = "subtitle";
		card.dataset.subtitleIndex = index;
		const top = document.createElement("div");
		top.className = "subtitle-top";
		const number = document.createElement("span");
		number.textContent = "SUBTITLE " + (index + 1);
		const del = document.createElement("button");
		del.className = "delete";
		del.textContent = "Delete";
		del.onclick = () => deleteSubtitle(index);
		top.append(number, del);
		const start = document.createElement("input");
		start.value = sub.start;
		start.placeholder = "00:00:01,000";
    start.dataset.editSnapshot = "";
    start.addEventListener("focus", () => { start.dataset.editSnapshot = makeSubtitleSnapshot(); });
    start.addEventListener("change", () => {
      if (start.dataset.editSnapshot) pushUndoSnapshot(start.dataset.editSnapshot);
      scheduleAutosave();
    });
		start.setAttribute("aria-label", "Start time");
		start.oninput = e => {
      subtitles[index].start = e.target.value;
      scheduleAutosave();
      updateVideoSubtitle();
      renderTimeline();
    };
		const end = document.createElement("input");
		end.value = sub.end;
		end.placeholder = "00:00:03,000";
    end.dataset.editSnapshot = "";
    end.addEventListener("focus", () => { end.dataset.editSnapshot = makeSubtitleSnapshot(); });
    end.addEventListener("change", () => {
      if (end.dataset.editSnapshot) pushUndoSnapshot(end.dataset.editSnapshot);
      scheduleAutosave();
    });
		end.setAttribute("aria-label", "End time");
		end.oninput = e => {
      subtitles[index].end = e.target.value;
      scheduleAutosave();
      updateVideoSubtitle();
      renderTimeline();
    };
		const text = document.createElement("textarea");
		text.value = sub.text;
		text.placeholder = "Enter Somali subtitle...";
    text.dataset.editSnapshot = "";
    text.addEventListener("focus", () => { text.dataset.editSnapshot = makeSubtitleSnapshot(); });
    text.addEventListener("change", () => {
      if (text.dataset.editSnapshot) pushUndoSnapshot(text.dataset.editSnapshot);
      scheduleAutosave();
    });
		text.setAttribute("aria-label", "Subtitle text");
		text.oninput = e => {
      subtitles[index].text = e.target.value;
      scheduleAutosave();
      updateVideoSubtitle();
      renderTimeline();
    };
		card.append(top, start, end, text);
		subtitleList.appendChild(card);
	});
  renderTimeline();
  updateVideoSubtitle();
  scheduleAutosave();
}

function addSubtitle() {
  recordUndo();
	subtitles.push({ start: "00:00:00,000", end: "00:00:03,000", text: "" });
	renderSubtitles();
	renderTimeline();
	updateVideoSubtitle();
	statusText.textContent = subtitles.length + " subtitles in workspace.";
}

function deleteSubtitle(index) {
  recordUndo();
	subtitles.splice(index, 1);
	renderSubtitles();
	renderTimeline();
	updateVideoSubtitle();
	statusText.textContent = subtitles.length + " subtitles in workspace.";
}

function exportSRT() {
	if (subtitles.length === 0) {
		alert("There are no subtitles to export.");
		return;
	}
	const content = subtitles.map((sub, index) =>
		(index + 1) + "\n" + sub.start + " --> " + sub.end + "\n" + sub.text
	).join("\n\n");
	const blob = new Blob(["\uFEFF" + content + "\n"], { type: "text/plain;charset=utf-8" });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = "somali-subtitles.srt";
	link.click();
	URL.revokeObjectURL(url);
	statusText.textContent = "SRT file exported successfully.";
}

function getQualitySettings() {
  const readNumber = (id, fallback, min, max, integer = false) => {
    const raw = Number(document.getElementById(id).value);
    if (!Number.isFinite(raw)) return fallback;
    const clamped = Math.min(max, Math.max(min, raw));
    return integer ? Math.round(clamped) : clamped;
  };

  return {
    maxCharsPerLine: readNumber("qaMaxChars", 42, 10, 80, true),
    maxLines: readNumber("qaMaxLines", 2, 1, 4, true),
    maxCPS: readNumber("qaMaxCPS", 20, 5, 40),
    minDuration: readNumber("qaMinDuration", 700, 100, 5000, true)
  };
}

function focusSubtitleFromReport(index) {
  const card = document.querySelector('.subtitle[data-subtitle-index="' + index + '"]');
  if (!card) return;
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.classList.add("qa-warning");
  const input = card.querySelector("input");
  if (input) input.focus({ preventScroll: true });
  const start = toMilliseconds(subtitles[index]?.start);
  if (!Number.isNaN(start) && start >= 0) {
    videoPlayer.currentTime = start / 1000;
    updateVideoSubtitle();
    updateTimelinePlayhead();
  }
}

function validateSubtitles() {
  const report = document.getElementById("validationReport");
  const settings = getQualitySettings();
  report.innerHTML = "";
  document.querySelectorAll(".subtitle.qa-error, .subtitle.qa-warning").forEach(card => {
    card.classList.remove("qa-error", "qa-warning");
  });

  const issues = [];
  const valid = [];
  const addIssue = (type, index, message) => {
    issues.push({ type, index, message });
  };

  if (subtitles.length === 0) {
    report.innerHTML = '<div class="qa-empty">Import an SRT file or add subtitles before running quality checks.</div>';
    return;
  }

  subtitles.forEach((sub, index) => {
    const start = toMilliseconds(sub.start);
    const end = toMilliseconds(sub.end);
    const number = index + 1;
    const text = typeof sub.text === "string" ? sub.text : String(sub.text ?? "");

    if (Number.isNaN(start) || Number.isNaN(end)) {
      addIssue("error", index, "Subtitle " + number + ": Invalid SRT timestamp. Use HH:MM:SS,mmm and keep minutes/seconds between 00 and 59.");
      return;
    }
    if (end <= start) {
      addIssue("error", index, "Subtitle " + number + ": End time must be later than start time.");
      return;
    }

    valid.push({ index, number, start, end, text });

    if (!text.trim()) {
      addIssue("error", index, "Subtitle " + number + ": Subtitle text is empty.");
      return;
    }

    if (text !== text.trim()) {
      addIssue("warning", index, "Subtitle " + number + ": Remove leading or trailing whitespace.");
    }

    const lines = text.split(/\r?\n/);
    if (lines.length > settings.maxLines) {
      addIssue("warning", index, "Subtitle " + number + ": Contains " + lines.length + " lines; configured maximum is " + settings.maxLines + ".");
    }

    lines.forEach((line, lineIndex) => {
      const characters = Array.from(line).length;
      if (characters > settings.maxCharsPerLine) {
        addIssue("warning", index, "Subtitle " + number + ", line " + (lineIndex + 1) + ": " + characters + " characters; configured maximum is " + settings.maxCharsPerLine + ".");
      }
      if (!line.trim() && lines.length > 1) {
        addIssue("warning", index, "Subtitle " + number + ": Contains an empty line.");
      }
    });

    const duration = end - start;
    if (duration < settings.minDuration) {
      addIssue("warning", index, "Subtitle " + number + ": Duration is " + duration + " ms; configured minimum is " + settings.minDuration + " ms.");
    }

    const characters = Array.from(text.replace(/\s+/g, " ").trim()).length;
    const cps = characters / (duration / 1000);
    if (cps > settings.maxCPS) {
      addIssue("warning", index, "Subtitle " + number + ": Reading speed is " + cps.toFixed(1) + " CPS; configured maximum is " + settings.maxCPS + " CPS.");
    }
  });

  // Compare intervals in chronological order and report every overlap pair.
  const chronological = [...valid].sort((a, b) => a.start - b.start);
  for (let i = 0; i < chronological.length; i++) {
    for (let j = i + 1; j < chronological.length; j++) {
      if (chronological[j].start >= chronological[i].end) break;
      addIssue(
        "warning",
        chronological[i].index,
        "Subtitle " + chronological[i].number + " overlaps subtitle " + chronological[j].number + "."
      );
    }
  }

  // Repeated adjacent subtitle text can indicate accidental duplication.
  for (let i = 1; i < chronological.length; i++) {
    const previous = chronological[i - 1].text.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    const current = chronological[i].text.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    if (previous && current && previous === current) {
      addIssue("warning", chronological[i].index, "Subtitle " + chronological[i].number + ": Text repeats the previous chronological subtitle.");
    }
  }

  if (lastImportDiagnostics.skippedBlocks > 0) {
    addIssue("warning", null, lastImportDiagnostics.skippedBlocks + " SRT block(s) could not be imported because no valid time line was found.");
  }

  const errors = issues.filter(issue => issue.type === "error").length;
  const warnings = issues.filter(issue => issue.type === "warning").length;
  const heading = document.createElement("h3");
  heading.textContent = "Subtitle Quality Report";
  report.appendChild(heading);

  const summary = document.createElement("div");
  summary.className = "qa-summary";
  summary.innerHTML =
    '<span class="qa-count success"><strong>' + (subtitles.length - valid.length) + '</strong> invalid timing</span>' +
    '<span class="qa-count error"><strong>' + errors + '</strong> errors</span>' +
    '<span class="qa-count warning"><strong>' + warnings + '</strong> warnings</span>' +
    '<span class="qa-count"><strong>' + valid.length + '/' + subtitles.length + '</strong> valid timings</span>';
  report.appendChild(summary);

  if (issues.length === 0) {
    const clean = document.createElement("div");
    clean.className = "qa-empty";
    clean.textContent = "No issues found under the current quality rules.";
    report.appendChild(clean);
  } else {
    const list = document.createElement("div");
    list.className = "qa-issue-list";
    issues.forEach(issue => {
      const item = document.createElement(issue.index === null ? "div" : "button");
      item.className = "qa-issue " + issue.type;
      item.textContent = (issue.type === "error" ? "ERROR — " : "REVIEW — ") + issue.message;
      if (issue.index !== null) {
        item.type = "button";
        item.addEventListener("click", () => focusSubtitleFromReport(issue.index));
        const card = document.querySelector('.subtitle[data-subtitle-index="' + issue.index + '"]');
        if (card) card.classList.add(issue.type === "error" ? "qa-error" : "qa-warning");
      }
      list.appendChild(item);
    });
    report.appendChild(list);
  }

  statusText.textContent = "Quality check complete: " + errors + " error(s), " + warnings + " warning(s).";
}

function replaceTextInSubtitles() {

  const find = document.getElementById("searchText").value;
  const replacement = document.getElementById("replaceText").value;

  if (!find) {
    alert("Enter a word or phrase to find.");
    return;
  }

  let count = 0;
  recordUndo();

  subtitles.forEach(sub => {

    const regex = new RegExp(
      find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "gi"
    );

    sub.text = sub.text.replace(regex, () => {
      count++;
      return replacement;
    });

  });

  renderSubtitles();
  renderTimeline();
  updateVideoSubtitle();

  statusText.textContent =
    count + " replacement(s) completed.";

  alert(count + " replacement(s) completed.");
}


function sortAndRenumber() {

  recordUndo();
  subtitles.sort((a, b) => {

    const timeA = toMilliseconds(a.start);
    const timeB = toMilliseconds(b.start);

    if (Number.isNaN(timeA)) return 1;
    if (Number.isNaN(timeB)) return -1;

    return timeA - timeB;

  });

  renderSubtitles();
}


function formatSRTTime(milliseconds) {

  const hours = Math.floor(milliseconds / 3600000);
  const minutes = Math.floor((milliseconds % 3600000) / 60000);
  const seconds = Math.floor((milliseconds % 60000) / 1000);
  const ms = milliseconds % 1000;

  return (
    String(hours).padStart(2, "0") + ":" +
    String(minutes).padStart(2, "0") + ":" +
    String(seconds).padStart(2, "0") + "," +
    String(ms).padStart(3, "0")
  );
}

function shiftTimings() {

  const seconds = Number(
    document.getElementById("shiftSeconds").value
  );

  if (!Number.isFinite(seconds)) {
    alert("Enter a valid time shift.");
    return;
  }

  const offset = Math.round(seconds * 1000);

  const updated = subtitles.map(sub => {

    const start = toMilliseconds(sub.start);
    const end = toMilliseconds(sub.end);

    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      end <= start ||
      start + offset < 0 ||
      end + offset < 0
    ) {
      return null;
    }

    return {
      start: formatSRTTime(start + offset),
      end: formatSRTTime(end + offset),
      text: sub.text
    };

  });

  if (updated.some(sub => sub === null)) {
    alert(
      "Time shift cancelled. At least one subtitle has invalid timing or would become negative."
    );
    return;
  }

  recordUndo();
  subtitles = updated;

  renderSubtitles();
  renderTimeline();
  updateVideoSubtitle();

  statusText.textContent =
    "All subtitle timings shifted by " + seconds + " seconds.";

}


function analyzeReadingSpeed() {

  const report = document.getElementById("validationReport");

  report.innerHTML = "";

  if (subtitles.length === 0) {
    report.textContent = "Import or add subtitles first.";
    return;
  }

  const heading = document.createElement("h3");
  heading.textContent = "Reading Speed Analysis";
  report.appendChild(heading);

  let warningCount = 0;
  const maxCPS = getQualitySettings().maxCPS;

  subtitles.forEach((sub, index) => {

    const start = toMilliseconds(sub.start);
    const end = toMilliseconds(sub.end);

    const item = document.createElement("div");
    item.className = "reading-report";

    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      end <= start
    ) {
      item.textContent =
        "Subtitle " + (index + 1) +
        ": Cannot analyze invalid timing.";

      item.classList.add("reading-warning");
      warningCount++;

      report.appendChild(item);
      return;
    }

    const duration = (end - start) / 1000;

    const characters = Array.from(
      sub.text.replace(/\s+/g, " ").trim()
    ).length;

    const cps = characters / duration;

    let message = "Reading speed is reasonable.";
    let cssClass = "reading-good";

    if (cps > maxCPS) {
      message = "Fast reading speed. Configured maximum is " + maxCPS + " CPS; consider shortening the text.";
      cssClass = "reading-warning";
      warningCount++;
    } else if (cps < 1 && characters > 0) {
      message = "Very slow reading speed. Review the timing.";
      cssClass = "reading-warning";
      warningCount++;
    }

    item.classList.add(cssClass);

    item.textContent =
      "Subtitle " + (index + 1) +
      " | " + cps.toFixed(1) + " CPS | " + message;

    report.appendChild(item);

  });

  const summary = document.createElement("p");

  summary.textContent =
    warningCount + " subtitle(s) need review.";

  report.prepend(summary);

}

const videoInput = document.getElementById("videoInput");
const videoPlayer = document.getElementById("videoPlayer");
const subtitleOverlay = document.getElementById("subtitleOverlay");
const videoStatus = document.getElementById("videoStatus");

let currentVideoURL = null;


const timelineViewport = document.getElementById("timelineViewport");
const timelineContent = document.getElementById("timelineContent");
const timelineRuler = document.getElementById("timelineRuler");
const timelineTrack = document.getElementById("timelineTrack");
const timelinePlayhead = document.getElementById("timelinePlayhead");
const timelineDurationLabel = document.getElementById("timelineDuration");

let PIXELS_PER_SECOND = 80;
const timelineZoom = document.getElementById("timelineZoom");
const timelineZoomValue = document.getElementById("timelineZoomValue");

function formatTimelineTime(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return String(minutes).padStart(2, "0") + ":" +
    String(remainingSeconds).padStart(2, "0");
}

function getTimelineDuration() {
  const videoDuration = Number.isFinite(videoPlayer.duration)
    ? videoPlayer.duration
    : 0;

  const latestSubtitleEnd = subtitles.reduce((latest, sub) => {
    const end = toMilliseconds(sub.end);
    return Number.isNaN(end) ? latest : Math.max(latest, end / 1000);
  }, 0);

  return Math.max(videoDuration, latestSubtitleEnd, 30);
}

function renderTimeline() {
  const duration = getTimelineDuration();
  const contentWidth = Math.max(
    timelineViewport.clientWidth,
    duration * PIXELS_PER_SECOND
  );

  timelineContent.style.width = contentWidth + "px";
  timelineRuler.innerHTML = "";
  timelineTrack.querySelectorAll(".timeline-block").forEach(block => block.remove());

  const tickInterval = duration > 600 ? 60 : duration > 180 ? 30 : 10;
  for (let second = 0; second <= duration; second += tickInterval) {
    const tick = document.createElement("div");
    tick.className = "timeline-tick";
    tick.style.left = (second * PIXELS_PER_SECOND) + "px";
    tick.textContent = formatTimelineTime(second);
    timelineRuler.appendChild(tick);
  }

  subtitles.forEach((sub, index) => {
    const start = toMilliseconds(sub.start);
    const end = toMilliseconds(sub.end);

    if (
      Number.isNaN(start) || Number.isNaN(end) ||
      end <= start || start < 0
    ) return;

    const block = document.createElement("button");
    block.type = "button";
    block.className = "timeline-block";
    block.dataset.subtitleIndex = index;
    block.style.left = ((start / 1000) * PIXELS_PER_SECOND) + "px";
    block.style.width = Math.max(
      5,
      ((end - start) / 1000) * PIXELS_PER_SECOND
    ) + "px";
    block.textContent = (index + 1) + ". " + (sub.text.trim() || "(empty subtitle)");
    block.title = "Drag to move. Drag the left or right edge to trim.";

    const leftHandle = document.createElement("span");
    leftHandle.className = "timeline-handle timeline-handle-left";
    leftHandle.setAttribute("aria-hidden", "true");

    const rightHandle = document.createElement("span");
    rightHandle.className = "timeline-handle timeline-handle-right";
    rightHandle.setAttribute("aria-hidden", "true");

    block.append(leftHandle, rightHandle);
    block.addEventListener("pointerdown", event => {
      beginTimelineEdit(event, block, index);
    });
    block.addEventListener("click", () => {
      if (block.dataset.wasDragged === "true") {
        block.dataset.wasDragged = "false";
        return;
      }
      videoPlayer.currentTime = toMilliseconds(subtitles[index].start) / 1000;
      updateVideoSubtitle();
      updateTimelinePlayhead();
      videoPlayer.focus();
    });
    timelineTrack.appendChild(block);
  });

  timelineDurationLabel.textContent = formatTimelineTime(duration);
  updateTimelinePlayhead();
}

function snapToHundredMilliseconds(milliseconds) {
  return Math.round(milliseconds / 100) * 100;
}

function beginTimelineEdit(event, block, index) {
  if (event.button !== 0) return;
  event.preventDefault();

  const target = event.target;
  const mode = target.classList.contains("timeline-handle-left")
    ? "resize-start"
    : target.classList.contains("timeline-handle-right")
      ? "resize-end"
      : "move";

  const initialStart = toMilliseconds(subtitles[index].start);
  const initialEnd = toMilliseconds(subtitles[index].end);
  if (Number.isNaN(initialStart) || Number.isNaN(initialEnd)) return;

  const initialX = event.clientX;
  let changed = false;
  let historyRecorded = false;

  block.classList.add("dragging");
  block.setPointerCapture(event.pointerId);

  function onPointerMove(moveEvent) {
    const deltaPixels = moveEvent.clientX - initialX;
    const deltaMs = snapToHundredMilliseconds(
      (deltaPixels / PIXELS_PER_SECOND) * 1000
    );

    let nextStart = initialStart;
    let nextEnd = initialEnd;

    if (mode === "move") {
      nextStart = Math.max(0, initialStart + deltaMs);
      nextEnd = nextStart + (initialEnd - initialStart);
    } else if (mode === "resize-start") {
      nextStart = Math.max(0, Math.min(initialEnd - 100, initialStart + deltaMs));
    } else {
      nextEnd = Math.max(initialStart + 100, initialEnd + deltaMs);
    }

    if (nextStart === initialStart && nextEnd === initialEnd) return;
    if (!historyRecorded) {
      recordUndo();
      historyRecorded = true;
    }
    changed = true;

    subtitles[index].start = formatSRTTime(nextStart);
    subtitles[index].end = formatSRTTime(nextEnd);

    // Update the selected block in place so pointer capture is not interrupted.
    block.style.left = ((nextStart / 1000) * PIXELS_PER_SECOND) + "px";
    block.style.width = Math.max(5, ((nextEnd - nextStart) / 1000) * PIXELS_PER_SECOND) + "px";
    block.title = subtitles[index].start + " --> " + subtitles[index].end;

    // Keep the corresponding subtitle editor fields synchronized.
    const card = document.querySelector('.subtitle[data-subtitle-index="' + index + '"]');
    if (card) {
      const fields = card.querySelectorAll("input");
      if (fields[0]) fields[0].value = subtitles[index].start;
      if (fields[1]) fields[1].value = subtitles[index].end;
    }

    updateVideoSubtitle();
    updateTimelinePlayhead();
  }

  function finishPointerEdit() {
    block.classList.remove("dragging");
    block.dataset.wasDragged = changed ? "true" : "false";
    block.removeEventListener("pointermove", onPointerMove);
    block.removeEventListener("pointerup", finishPointerEdit);
    block.removeEventListener("pointercancel", finishPointerEdit);

    if (changed) {
      scheduleAutosave();
      renderSubtitles();
      renderTimeline();
      updateVideoSubtitle();
      statusText.textContent = "Subtitle " + (index + 1) + " timing updated.";
    }
  }

  block.addEventListener("pointermove", onPointerMove);
  block.addEventListener("pointerup", finishPointerEdit);
  block.addEventListener("pointercancel", finishPointerEdit);
}

function updateTimelinePlayhead() {
  const currentTime = Number.isFinite(videoPlayer.currentTime)
    ? videoPlayer.currentTime
    : 0;
  const x = currentTime * PIXELS_PER_SECOND;

  timelinePlayhead.style.left = x + "px";

  const activeIndex = subtitles.findIndex(sub => {
    const start = toMilliseconds(sub.start);
    const end = toMilliseconds(sub.end);
    return !Number.isNaN(start) && !Number.isNaN(end) &&
      end > start && currentTime * 1000 >= start &&
      currentTime * 1000 < end;
  });

  timelineTrack.querySelectorAll(".timeline-block").forEach(block => {
    block.classList.toggle(
      "active",
      Number(block.dataset.subtitleIndex) === activeIndex
    );
  });

  document.querySelectorAll(".subtitle[data-subtitle-index]").forEach(card => {
    card.classList.toggle(
      "active-subtitle",
      Number(card.dataset.subtitleIndex) === activeIndex
    );
  });
}


// Upload video
videoInput.addEventListener("change", function(event) {

  const file = event.target.files[0];

  if (!file) return;

  if (!file.type.startsWith("video/")) {
    alert("Please select a valid video file.");
    return;
  }

  // Release previously uploaded video
  if (currentVideoURL) {
    URL.revokeObjectURL(currentVideoURL);
  }

  currentVideoURL = URL.createObjectURL(file);

  videoPlayer.src = currentVideoURL;
  videoPlayer.load();
  videoPlayer.addEventListener("loadedmetadata", renderTimeline, { once: true });

  subtitleOverlay.style.display = "none";

  videoStatus.textContent =
    "Loaded video: " + file.name;

});

// Synchronize subtitles with video playback
function updateVideoSubtitle() {

  const currentTime = videoPlayer.currentTime * 1000;

  const activeSubtitle = subtitles.find(sub => {

    const start = toMilliseconds(sub.start);
    const end = toMilliseconds(sub.end);

    return (
      !Number.isNaN(start) &&
      !Number.isNaN(end) &&
      end > start &&
      currentTime >= start &&
      currentTime < end
    );

  });

  if (activeSubtitle && activeSubtitle.text.trim()) {

    subtitleOverlay.textContent = activeSubtitle.text;

    subtitleOverlay.style.display = "block";

  } else {

    subtitleOverlay.textContent = "";

    subtitleOverlay.style.display = "none";

  }

}

// Listen to video playback
videoPlayer.addEventListener(
  "timeupdate",
  updateVideoSubtitle
);
videoPlayer.addEventListener("timeupdate", updateTimelinePlayhead);

videoPlayer.addEventListener(
  "seeked",
  updateVideoSubtitle
);
videoPlayer.addEventListener("seeked", updateTimelinePlayhead);
videoPlayer.addEventListener("loadedmetadata", renderTimeline);

// Version 0.7: subtitle appearance and reusable presets.
const styleControls = {
  language: document.getElementById("subtitleLanguage"),
  fontFamily: document.getElementById("fontFamily"),
  fontSize: document.getElementById("fontSize"),
  textColor: document.getElementById("subtitleColor"),
  background: document.getElementById("subtitleBackground"),
  backgroundOpacity: document.getElementById("backgroundOpacity"),
  position: document.getElementById("subtitlePosition"),
  alignment: document.getElementById("subtitleAlignment"),
  weight: document.getElementById("subtitleWeight"),
  outline: document.getElementById("subtitleOutline")
};

const styleDefaults = {
  language: "so",
  fontFamily: "Arial, sans-serif",
  fontSize: 28,
  textColor: "#ffffff",
  background: "#000000",
  backgroundOpacity: 65,
  position: "bottom",
  alignment: "center",
  weight: "600",
  outline: true
};

const builtInStylePresets = {
  documentary: {
    ...styleDefaults,
    fontSize: 26,
    backgroundOpacity: 62,
    weight: "600",
    outline: true
  },
  cinema: {
    ...styleDefaults,
    fontSize: 32,
    backgroundOpacity: 78,
    weight: "700",
    outline: true
  },
  minimal: {
    ...styleDefaults,
    fontSize: 26,
    backgroundOpacity: 0,
    weight: "600",
    outline: true
  }
};

const stylePresetSelect = document.getElementById("stylePreset");
const presetNameInput = document.getElementById("presetName");
const savePresetButton = document.getElementById("saveStylePreset");
const deletePresetButton = document.getElementById("deleteStylePreset");
const fontSizeValue = document.getElementById("fontSizeValue");
const backgroundOpacityValue = document.getElementById("backgroundOpacityValue");
const STYLE_PRESETS_STORAGE_KEY = "somaliSubtitleToolkit.stylePresets.v1";

function getSavedStylePresets() {
  try {
    const saved = JSON.parse(localStorage.getItem(STYLE_PRESETS_STORAGE_KEY) || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch (error) {
    console.warn("Could not read saved style presets:", error);
    return {};
  }
}

function hexToRgba(hex, opacityPercent) {
  const normalized = hex.replace("#", "");
  const safeHex = normalized.length === 3
    ? normalized.split("").map(char => char + char).join("")
    : normalized;
  const number = Number.parseInt(safeHex, 16);

  if (!Number.isFinite(number)) return "rgba(0, 0, 0, 0.65)";

  const red = (number >> 16) & 255;
  const green = (number >> 8) & 255;
  const blue = number & 255;
  const alpha = Math.min(100, Math.max(0, Number(opacityPercent))) / 100;

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function readCurrentStyleSettings() {
  return {
    language: styleControls.language.value,
    fontFamily: styleControls.fontFamily.value,
    fontSize: Number(styleControls.fontSize.value),
    textColor: styleControls.textColor.value,
    background: styleControls.background.value,
    backgroundOpacity: Number(styleControls.backgroundOpacity.value),
    position: styleControls.position.value,
    alignment: styleControls.alignment.value,
    weight: styleControls.weight.value,
    outline: styleControls.outline.checked
  };
}

function applyStyleSettings(settings) {
  const merged = { ...styleDefaults, ...settings };

  styleControls.language.value = merged.language;
  styleControls.fontFamily.value = merged.fontFamily;
  styleControls.fontSize.value = merged.fontSize;
  styleControls.textColor.value = merged.textColor;
  styleControls.background.value = merged.background;
  styleControls.backgroundOpacity.value = merged.backgroundOpacity;
  styleControls.position.value = merged.position;
  styleControls.alignment.value = merged.alignment;
  styleControls.weight.value = merged.weight;
  styleControls.outline.checked = Boolean(merged.outline);

  fontSizeValue.textContent = merged.fontSize + " px";
  backgroundOpacityValue.textContent = merged.backgroundOpacity + "%";

  subtitleOverlay.style.fontFamily = merged.fontFamily;
  subtitleOverlay.style.fontSize = merged.fontSize + "px";
  subtitleOverlay.style.color = merged.textColor;
  subtitleOverlay.style.backgroundColor = hexToRgba(
    merged.background,
    merged.backgroundOpacity
  );
  subtitleOverlay.style.fontWeight = merged.weight;
  subtitleOverlay.style.textAlign = merged.alignment;

  subtitleOverlay.classList.remove(
    "position-middle", "position-top",
    "align-left", "align-center", "align-right"
  );

  if (merged.position === "middle") {
    subtitleOverlay.classList.add("position-middle");
  } else if (merged.position === "top") {
    subtitleOverlay.classList.add("position-top");
  }

  subtitleOverlay.classList.add("align-" + merged.alignment);

  if (merged.outline) {
    subtitleOverlay.style.textShadow =
      "0 2px 3px rgba(0,0,0,.95), 1px 0 2px rgba(0,0,0,.9), -1px 0 2px rgba(0,0,0,.9)";
    subtitleOverlay.style.webkitTextStroke = "0.25px rgba(0,0,0,.55)";
  } else {
    subtitleOverlay.style.textShadow = "none";
    subtitleOverlay.style.webkitTextStroke = "0";
  }

  // Somali and English both use left-to-right writing.
  // Mixed text uses automatic direction handling for embedded scripts.
  if (merged.language === "mixed") {
    subtitleOverlay.lang = "und";
    subtitleOverlay.dir = "auto";
    subtitleOverlay.style.unicodeBidi = "plaintext";
  } else {
    subtitleOverlay.lang = merged.language;
    subtitleOverlay.dir = "ltr";
    subtitleOverlay.style.unicodeBidi = "normal";
  }
}

function refreshSavedPresetOptions() {
  const selectedValue = stylePresetSelect.value;
  stylePresetSelect.querySelectorAll('option[data-custom="true"]').forEach(option => option.remove());

  const saved = getSavedStylePresets();
  Object.keys(saved).sort((a, b) => a.localeCompare(b)).forEach(name => {
    const option = document.createElement("option");
    option.value = "custom:" + name;
    option.textContent = name;
    option.dataset.custom = "true";
    stylePresetSelect.appendChild(option);
  });

  if ([...stylePresetSelect.options].some(option => option.value === selectedValue)) {
    stylePresetSelect.value = selectedValue;
  }
}

function saveStylePreset() {
  const name = presetNameInput.value.trim();

  if (!name) {
    alert("Enter a name for your style preset.");
    presetNameInput.focus();
    return;
  }

  const normalizedName = name.slice(0, 32);
  const saved = getSavedStylePresets();
  saved[normalizedName] = readCurrentStyleSettings();

  try {
    localStorage.setItem(STYLE_PRESETS_STORAGE_KEY, JSON.stringify(saved));
    refreshSavedPresetOptions();
    stylePresetSelect.value = "custom:" + normalizedName;
    statusText.textContent = 'Style preset "' + normalizedName + '" saved in this browser.';
    presetNameInput.value = "";
  } catch (error) {
    alert("Could not save the preset. Your browser may have local storage disabled or full.");
    console.error(error);
  }
}

function deleteStylePreset() {
  const selected = stylePresetSelect.value;

  if (!selected.startsWith("custom:")) {
    alert("Choose one of your saved custom presets before deleting.");
    return;
  }

  const name = selected.slice("custom:".length);
  const saved = getSavedStylePresets();
  delete saved[name];

  try {
    localStorage.setItem(STYLE_PRESETS_STORAGE_KEY, JSON.stringify(saved));
    refreshSavedPresetOptions();
    stylePresetSelect.value = "documentary";
    applyStyleSettings(builtInStylePresets.documentary);
    statusText.textContent = 'Style preset "' + name + '" deleted.';
  } catch (error) {
    alert("Could not update saved presets in this browser.");
    console.error(error);
  }
}

function loadSelectedStylePreset() {
  const selected = stylePresetSelect.value;

  if (Object.prototype.hasOwnProperty.call(builtInStylePresets, selected)) {
    applyStyleSettings(builtInStylePresets[selected]);
    scheduleAutosave();
    statusText.textContent = "Applied " + selected + " subtitle style.";
    return;
  }

  if (selected.startsWith("custom:")) {
    const name = selected.slice("custom:".length);
    const saved = getSavedStylePresets();

    if (saved[name]) {
      applyStyleSettings(saved[name]);
      scheduleAutosave();
      statusText.textContent = 'Applied "' + name + '" subtitle style.';
    }
  }
}

Object.values(styleControls).forEach(control => {
  control.addEventListener("input", () => {
    applyStyleSettings(readCurrentStyleSettings());
    scheduleAutosave();
  });
  control.addEventListener("change", () => {
    applyStyleSettings(readCurrentStyleSettings());
    scheduleAutosave();
  });
});

stylePresetSelect.addEventListener("change", loadSelectedStylePreset);
savePresetButton.addEventListener("click", saveStylePreset);
deletePresetButton.addEventListener("click", deleteStylePreset);

refreshSavedPresetOptions();
stylePresetSelect.value = "documentary";
applyStyleSettings(builtInStylePresets.documentary);

// Keyboard shortcuts. Do not intercept typing inside form fields.
document.addEventListener("keydown", function(event) {
  const target = event.target;
  const isTyping = target.matches("input, textarea, select") ||
    target.isContentEditable;
  const modifier = event.ctrlKey || event.metaKey;

  // Let the browser handle native text undo/redo while editing a field.
  if (isTyping) return;

  if (modifier && !event.altKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redoEdit();
    else undoEdit();
    return;
  }
  if (modifier && !event.altKey && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redoEdit();
    return;
  }
  if (modifier || event.altKey) return;

  if (event.code === "Space") {
    event.preventDefault();
    if (videoPlayer.paused) videoPlayer.play();
    else videoPlayer.pause();
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    videoPlayer.currentTime = Math.max(0, videoPlayer.currentTime - 5);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    const maxTime = Number.isFinite(videoPlayer.duration)
      ? videoPlayer.duration
      : videoPlayer.currentTime + 5;
    videoPlayer.currentTime = Math.min(maxTime, videoPlayer.currentTime + 5);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    jumpToAdjacentSubtitle(-1);
  } else if (event.key === "ArrowDown") {
    event.preventDefault();
    jumpToAdjacentSubtitle(1);
  }
});

function jumpToAdjacentSubtitle(direction) {
  if (subtitles.length === 0) return;

  const valid = subtitles
    .map((sub, index) => ({
      index,
      start: toMilliseconds(sub.start)
    }))
    .filter(item => !Number.isNaN(item.start))
    .sort((a, b) => a.start - b.start);

  if (valid.length === 0) return;

  const current = videoPlayer.currentTime * 1000;
  let target;

  if (direction > 0) {
    target = valid.find(item => item.start > current);
    if (!target) target = valid[0];
  } else {
    for (let i = valid.length - 1; i >= 0; i--) {
      if (valid[i].start < current) {
        target = valid[i];
        break;
      }
    }
    if (!target) target = valid[valid.length - 1];
  }

  videoPlayer.currentTime = target.start / 1000;
  updateVideoSubtitle();
  updateTimelinePlayhead();
}

timelineZoom.addEventListener("input", function(event) {
  PIXELS_PER_SECOND = Number(event.target.value);
  timelineZoomValue.textContent = PIXELS_PER_SECOND + " px/s";
  renderTimeline();
  scheduleAutosave();
});

window.addEventListener("resize", renderTimeline);

["qaMaxChars", "qaMaxLines", "qaMaxCPS", "qaMinDuration"].forEach(id => {
  document.getElementById(id).addEventListener("change", scheduleAutosave);
});

// Initial timeline and browser-local project recovery.
renderTimeline();
restoreAutosaveIfAvailable();

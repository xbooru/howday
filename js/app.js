import * as storage from "./storage.js";
import { toDateKey, parseDateKey, monthSummary } from "./calc.js";
import { t, setLocale } from "./i18n.js";
import {
  initStaticText,
  renderCalendar,
  renderSummary,
  openDayDialog,
  openSettingsDialog,
  openUpdateDialog,
  showToast,
  animateMonthTotal,
} from "./ui.js";

const RELEASE = globalThis.HOWDAY_RELEASE || {
  version: "0.0.0",
  changes: [],
};
const SEEN_VERSION_KEY = "howday_seen_version";
let state = storage.loadState();
let todayKey = toDateKey(new Date());
const startDate = new Date();
let view = {
  year: startDate.getFullYear(),
  month: startDate.getMonth(),
};
let deferredInstallPrompt = null;
let updateNotice = null;

const byId = (id) => document.getElementById(id);

function isNewerVersion(candidate, base) {
  const a = String(candidate || "").split(".").map((part) => Number.parseInt(part, 10) || 0);
  const b = String(base || "").split(".").map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const x = a[index] || 0;
    const y = b[index] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

function readSeenVersion() {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

function writeSeenVersion(version) {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, version);
  } catch {
    // Настройки браузера могут запрещать localStorage: приложение продолжает работать.
  }
}

function setUpdateNotice(notice) {
  updateNotice = notice;
  const button = byId("updateButton");
  if (button) button.hidden = false;
}

function hideUpdateNotice() {
  updateNotice = null;
  const button = byId("updateButton");
  if (button) button.hidden = true;
}

function checkAppliedUpdate() {
  const seen = readSeenVersion();
  const current = RELEASE.version;
  let hadState = false;
  try {
    hadState = localStorage.getItem(storage.STORAGE_KEY) !== null;
  } catch {
    hadState = false;
  }

  if (!seen) {
    if (hadState && current !== "0.0.0") {
      setUpdateNotice({
        mode: "applied",
        version: current,
        changes: RELEASE.changes,
      });
    } else {
      writeSeenVersion(current);
    }
    return;
  }
  if (isNewerVersion(current, seen)) {
    setUpdateNotice({
      mode: "applied",
      version: current,
      changes: RELEASE.changes,
    });
  }
}

function requestWorkerRelease(worker) {
  return new Promise((resolve) => {
    if (!worker) {
      resolve(null);
      return;
    }
    try {
      const channel = new MessageChannel();
      const timer = setTimeout(() => resolve(null), 700);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        resolve(event.data);
      };
      worker.postMessage({ type: "GET_VERSION" }, [channel.port2]);
    } catch {
      resolve(null);
    }
  });
}

function showWaitingUpdate(worker) {
  if (!worker || !navigator.serviceWorker.controller) return;
  requestWorkerRelease(worker).then((info) => {
    const version = info?.version || "";
    if (version && !isNewerVersion(version, RELEASE.version)) return;
    setUpdateNotice({
      mode: "waiting",
      worker,
      version,
      changes: Array.isArray(info?.changes) ? info.changes : [],
    });
  });
}

function applyWaitingUpdate(notice) {
  if (!notice?.worker) return;
  if (notice.version) writeSeenVersion(notice.version);
  hideUpdateNotice();
  notice.worker.postMessage({ type: "SKIP_WAITING" });
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", reload, {
    once: true,
  });
  setTimeout(reload, 1500);
}

function acknowledgeAppliedUpdate(notice) {
  writeSeenVersion(notice.version || RELEASE.version);
  hideUpdateNotice();
}

function openUpdateNotice() {
  if (!updateNotice) return;
  const notice = updateNotice;
  openUpdateDialog({
    version: notice.version,
    changes: notice.changes,
    applied: notice.mode === "applied",
    onApply() {
      if (notice.mode === "waiting") {
        applyWaitingUpdate(notice);
      } else {
        acknowledgeAppliedUpdate(notice);
      }
    },
    onLater() {},
  });
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function applyTheme(theme = state.settings.theme) {
  const actual = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = actual;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", actual === "dark" ? "#302F2C" : "#EFEDE3");
  }
  const manifest = byId("manifestLink");
  if (manifest) {
    manifest.setAttribute(
      "href",
      actual === "dark"
        ? "../manifest-dark.webmanifest"
        : "../manifest.webmanifest",
    );
  }
}

function renderSettingsVersion() {
  const element = byId("settingsVersion");
  if (element) {
    element.textContent = t("aboutBrand", { version: RELEASE.version });
  }
}

function render() {
  renderCalendar({
    year: view.year,
    month: view.month,
    todayKey,
    state,
  });
  renderSummary({
    state,
    year: view.year,
    month: view.month,
    todayKey,
  });
}

function persist() {
  if (!storage.saveState(state)) {
    showToast(t("storageError"));
  }
}

function rememberRecent(base, comment) {
  const clean = comment.trim().slice(0, 200);
  const existing = state.recent.find(
    (item) => item.base === base && item.comment === clean,
  );
  if (existing) {
    existing.count += 1;
    existing.lastUsed = Date.now();
  } else {
    state.recent.push({
      base,
      comment: clean,
      count: 1,
      lastUsed: Date.now(),
    });
  }
  state.recent.sort(
    (a, b) => b.count - a.count || b.lastUsed - a.lastUsed,
  );
  state.recent = state.recent.slice(0, 12);
}

function forgetRecent(base, comment) {
  const next = state.recent.filter(
    (item) => item.base !== base || item.comment !== comment,
  );
  if (next.length === state.recent.length) return;
  state.recent = next;
  persist();
}

function showMonth(year, month) {
  view = { year, month };
  render();
}

function shiftMonth(delta) {
  const date = new Date(view.year, view.month + delta, 1);
  showMonth(date.getFullYear(), date.getMonth());
}

function openDay(dateKey) {
  const date = parseDateKey(dateKey);
  view = { year: date.getFullYear(), month: date.getMonth() };
  render();

  openDayDialog({
    dateKey,
    shift: state.shifts[dateKey] || null,
    event: state.events[dateKey] || null,
    recent: state.recent,
    settings: state.settings,
    onSave(payload) {
      const before = monthSummary(state, view.year, view.month).total;
      if (payload.base > 0) {
        state.shifts[dateKey] = {
          type: "day",
          base: payload.base,
          comment: payload.comment,
          supplementMode: payload.supplementMode,
          supplementValue: payload.supplementValue,
        };
        rememberRecent(payload.base, payload.comment);
      }
      if (payload.event) {
        state.events[dateKey] = { text: payload.event };
      } else {
        delete state.events[dateKey];
      }
      persist();
      render();
      if (payload.base > 0) {
        const after = monthSummary(state, view.year, view.month).total;
        animateMonthTotal(before, after);
      }
    },
    onDelete() {
      delete state.shifts[dateKey];
      delete state.events[dateKey];
      persist();
      render();
    },
    onDeleteRecent(item) {
      forgetRecent(item.base, item.comment);
    },
  });
}

function exportData() {
  const blob = new Blob([storage.exportState(state)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `howday-${todayKey}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importData(text) {
  if (!window.confirm(t("importConfirm"))) return false;
  try {
    const imported = storage.importState(text);
    state = imported;
    setLocale(state.settings.locale || "ru");
    applyTheme();
    initStaticText();
    renderSettingsVersion();
    persist();
    render();
    showToast(t("importSuccess"));
    return true;
  } catch (error) {
    console.warn("HowDay: импорт не удался", error);
    window.alert(t("importError"));
    return false;
  }
}

async function installApp() {
  if (deferredInstallPrompt) {
    const prompt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch (error) {
      console.warn("HowDay: установка не удалась", error);
    }
    return;
  }
  window.alert(t("installInstructions"));
}

function openSettings() {
  openSettingsDialog({
    state,
    installed: isStandalone(),
    onTheme(theme) {
      state.settings.theme = theme;
      applyTheme();
      persist();
    },
    onWeekend(mode, value) {
      const numeric = Math.max(0, Math.floor(Number(value) || 0));
      state.settings.weekendSupplement = {
        mode,
        value: mode === "percent" ? Math.min(numeric, 1000) : numeric,
      };
      persist();
      render();
    },
    onExport: exportData,
    onImport: importData,
    onInstall: installApp,
  });
}

function refreshToday() {
  const current = toDateKey(new Date());
  if (current === todayKey) return;
  todayKey = current;
  render();
}

function bindEvents() {
  byId("prevMonth").onclick = () => shiftMonth(-1);
  byId("nextMonth").onclick = () => shiftMonth(1);
  byId("addButton").onclick = () => openDay(todayKey);
  byId("todayRow").onclick = () => openDay(todayKey);
  byId("settingsButton").onclick = openSettings;
  byId("updateButton").onclick = openUpdateNotice;
  byId("days").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-date]");
    if (button) openDay(button.dataset.date);
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    showToast(t("installInstalled"));
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshToday();
  });
  setInterval(refreshToday, 60000);
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const siteRoot = new URL("../", import.meta.url);
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register(
        new URL("sw.js", siteRoot),
        {
          scope: siteRoot.href,
          updateViaCache: "none",
        },
      );
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (
            worker.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            showWaitingUpdate(worker);
          }
        });
      });
      if (registration.waiting) {
        showWaitingUpdate(registration.waiting);
      }
      registration.update().catch(() => {});
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) registration.update().catch(() => {});
      });
      setInterval(() => {
        registration.update().catch(() => {});
      }, 5 * 60 * 1000);
    } catch (error) {
      console.warn("HowDay: service worker не зарегистрирован", error);
    }
  });
}

function init() {
  setLocale(state.settings.locale || "ru");
  initStaticText();
  renderSettingsVersion();
  applyTheme();
  bindEvents();
  render();
  checkAppliedUpdate();
  registerServiceWorker();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}

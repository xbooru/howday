import {
  t,
  localeTag,
  weekdaysShort,
  monthName,
} from "./i18n.js";
import {
  toDateKey,
  parseDateKey,
  formatMoney,
  daySummary,
  monthSummary,
  manualSupplementAmount,
  autoSupplementAmount,
  isRedDay,
} from "./calc.js";

const byId = (id) => document.getElementById(id);

export function initStaticText() {
  document.title = t("appTitle");
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
  });
}

function formatDateLong(dateKey) {
  return new Intl.DateTimeFormat(localeTag(), {
    day: "numeric",
    month: "long",
    weekday: "long",
  }).format(parseDateKey(dateKey));
}

function parseIntegerField(value) {
  const cleaned = String(value).replace(/\s+/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const number = Number(cleaned);
  return Number.isSafeInteger(number) ? number : null;
}

let headerMeasureContext = null;
let headerFitFrame = 0;

function numberInkHeight(element) {
  const style = getComputedStyle(element);
  if (!headerMeasureContext) {
    headerMeasureContext = document.createElement("canvas").getContext("2d");
  }
  if (headerMeasureContext) {
    headerMeasureContext.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const metrics = headerMeasureContext.measureText(element.textContent || "");
    const ink =
      (metrics.actualBoundingBoxAscent || 0) +
      (metrics.actualBoundingBoxDescent || 0);
    if (ink > 0) return ink;
  }
  return (parseFloat(style.fontSize) || 0) * 0.72;
}

function fitLabelHeight(element, targetHeight) {
  element.style.fontSize = "";
  const baseSize = parseFloat(getComputedStyle(element).fontSize) || 0;
  const baseHeight = element.getBoundingClientRect().height;
  if (!baseSize || !baseHeight || !targetHeight) return;
  element.style.fontSize = `${((baseSize * targetHeight) / baseHeight).toFixed(2)}px`;
}

function fitMonthTitle() {
  const number = byId("monthNumber");
  const month = byId("monthName");
  const year = byId("year");
  if (!number || !month || !year) return;
  const target = numberInkHeight(number);
  if (!target) return;
  fitLabelHeight(month, target);
  fitLabelHeight(year, target);
}

function scheduleHeaderFit() {
  if (headerFitFrame) return;
  headerFitFrame = requestAnimationFrame(() => {
    headerFitFrame = 0;
    fitMonthTitle();
  });
}

if (typeof window !== "undefined") {
  window.addEventListener("resize", scheduleHeaderFit, { passive: true });
  if (document.fonts) {
    document.fonts.ready.then(scheduleHeaderFit);
    document.fonts.addEventListener?.("loadingdone", scheduleHeaderFit);
  }
}

export function renderCalendar({ year, month, todayKey, state }) {
  byId("year").textContent = String(year);
  byId("monthNumber").textContent = String(month + 1);
  byId("monthName").textContent = monthName(month).slice(0, 3);
  scheduleHeaderFit();

  const weekdays = byId("weekdays");
  weekdays.replaceChildren();
  for (const label of weekdaysShort()) {
    const item = document.createElement("span");
    item.textContent = label;
    weekdays.append(item);
  }

  const daysElement = byId("days");
  daysElement.replaceChildren();
  const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysCount = new Date(year, month + 1, 0).getDate();

  for (let index = 0; index < firstDay; index += 1) {
    const blank = document.createElement("span");
    blank.className = "day-spacer";
    blank.setAttribute("aria-hidden", "true");
    daysElement.append(blank);
  }

  for (let day = 1; day <= daysCount; day += 1) {
    const date = new Date(year, month, day);
    const key = toDateKey(date);
    const summary = daySummary(state, key);
    const event = state.events?.[key] || null;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day";
    button.dataset.date = key;
    button.textContent = String(day);

    if (summary.hasShift) button.classList.add("has-shift");
    if (event?.text) button.classList.add("has-event");
    if (isRedDay(key)) button.classList.add("is-red");
    if (key === todayKey) button.classList.add("is-today");

    const label = [formatDateLong(key)];
    if (summary.hasShift) label.push(formatMoney(summary.total, localeTag()));
    if (event?.text) label.push(event.text);
    button.setAttribute("aria-label", label.join(", "));
    daysElement.append(button);
  }
}

export function renderSummary({ state, year, month, todayKey }) {
  const monthData = monthSummary(state, year, month);
  const today = daySummary(state, todayKey);
  const todayRow = byId("todayRow");
  const todayValue = byId("todayValue");
  const todayDetail = byId("todayDetail");
  const todayMark = byId("todayMark");
  const addButton = byId("addButton");

  todayRow.classList.toggle("has-shift", today.hasShift);
  todayRow.classList.toggle("is-empty", !today.hasShift);
  addButton.classList.toggle("is-quiet", today.hasShift);

  if (today.hasShift) {
    todayValue.hidden = false;
    todayValue.textContent = formatMoney(today.base, localeTag());
    const supplement = today.manual + today.auto;
    todayDetail.hidden = supplement <= 0;
    todayDetail.textContent =
      supplement > 0
        ? t("todaySupplement", {
            amount: formatMoney(supplement, localeTag()),
          })
        : "";
    todayMark.textContent = "✓";
  } else {
    todayValue.hidden = true;
    todayValue.textContent = "";
    todayDetail.hidden = true;
    todayDetail.textContent = "";
    todayMark.textContent = "+";
  }

  byId("monthTotal").textContent = formatMoney(monthData.total, localeTag());
  byId("monthCount").textContent = t("shiftsCount", {
    count: monthData.count,
  });
}

let monthAnimation = 0;
let monthDeltaTimer = 0;
export function animateMonthTotal(from, to) {
  const element = byId("monthTotal");
  const delta = byId("monthDelta");
  if (!element) return;
  cancelAnimationFrame(monthAnimation);
  clearTimeout(monthDeltaTimer);
  const reduceMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (
    reduceMotion ||
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    from === to
  ) {
    element.textContent = formatMoney(to, localeTag());
    element.classList.remove("is-gaining");
    if (delta) {
      delta.className = "month-delta";
      delta.textContent = "";
    }
    return;
  }
  const deltaValue = to - from;
  const started = performance.now();
  const duration = 1000;
  element.textContent = formatMoney(from, localeTag());
  element.classList.remove("is-gaining");
  void element.offsetWidth;
  element.classList.add("is-gaining");
  if (delta) {
    delta.textContent = `${deltaValue > 0 ? "+" : "−"} ${formatMoney(
      Math.abs(deltaValue),
      localeTag(),
    )}`;
    delta.className = "month-delta";
    void delta.offsetWidth;
    delta.classList.add("is-visible");
    if (deltaValue < 0) delta.classList.add("is-negative");
    monthDeltaTimer = setTimeout(() => {
      delta.className = "month-delta";
      delta.textContent = "";
    }, 1400);
  }
  const frame = (now) => {
    const progress = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - progress, 4);
    const value = Math.round(from + (to - from) * eased);
    element.textContent = formatMoney(value, localeTag());
    if (progress < 1) {
      monthAnimation = requestAnimationFrame(frame);
    } else {
      element.textContent = formatMoney(to, localeTag());
      element.classList.remove("is-gaining");
      monthAnimation = 0;
    }
  };
  monthAnimation = requestAnimationFrame(frame);
}

export function openDayDialog({
  dateKey,
  shift,
  event,
  recent,
  settings,
  onSave,
  onDelete,
  onDeleteRecent,
}) {
  const dialog = byId("dayDialog");
  const form = byId("dayForm");
  const title = byId("dayDialogTitle");
  const baseInput = byId("baseInput");
  const commentInput = byId("commentInput");
  const eventInput = byId("eventInput");
  const supplementButtons = [
    ...document.querySelectorAll("#supplementModes button"),
  ];
  const supplementWrap = byId("supplementWrap");
  const supplementInput = byId("supplementInput");
  const supplementUnit = byId("supplementUnit");
  const autoNote = byId("autoNote");
  const error = byId("dayError");
  const quickSection = byId("quickSection");
  const quickList = byId("quickList");
  const detailsSection = byId("dayDetails");
  const deleteButton = byId("dayDelete");

  const formattedDate = formatDateLong(dateKey);
  title.textContent = formattedDate;

  let mode = shift?.supplementMode || "none";

  function hideError() {
    error.hidden = true;
    error.textContent = "";
  }

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
  }

  function updatePreview() {
    const parsedBase = parseIntegerField(baseInput.value);
    const base = parsedBase ?? 0;
    const supplementValue = parseIntegerField(supplementInput.value) ?? 0;
    const manual = manualSupplementAmount(base, mode, supplementValue);
    const auto = autoSupplementAmount(settings, dateKey, base);

    if (isRedDay(dateKey) && settings.weekendSupplement?.mode !== "none") {
      const rule = settings.weekendSupplement;
      const valueText =
        rule.mode === "percent"
          ? `${rule.value}%`
          : formatMoney(rule.value, localeTag());
      autoNote.textContent =
        base > 0
          ? t("autoWeekendAmount", {
              value: valueText,
              amount: formatMoney(auto, localeTag()),
            })
          : t("autoWeekend", { value: valueText });
      autoNote.hidden = false;
    } else {
      autoNote.hidden = true;
      autoNote.textContent = "";
    }

    if (parsedBase === null || parsedBase <= 0) {
      byId("dayTotalPreview").textContent = "—";
    } else {
      byId("dayTotalPreview").textContent = formatMoney(
        base + manual + auto,
        localeTag(),
      );
    }
  }

  function setMode(nextMode) {
    mode = nextMode;
    for (const button of supplementButtons) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.mode === mode),
      );
    }
    supplementWrap.hidden = mode === "none";
    supplementUnit.textContent = mode === "percent" ? "%" : "₽";
    updatePreview();
  }

  for (const button of supplementButtons) {
    button.onclick = () => {
      hideError();
      setMode(button.dataset.mode);
    };
  }

  let recentItems = (recent || []).slice(0, 8);

  function renderQuickItems() {
    quickList.replaceChildren();
    quickSection.hidden = recentItems.length === 0;

    for (const item of recentItems) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "quick-item";
      const amountText = formatMoney(item.base, localeTag());
      const label = item.comment ? `${amountText} · ${item.comment}` : amountText;
      const amount = document.createElement("span");
      amount.className = "quick-amount";
      amount.textContent = amountText;
      const comment = document.createElement("span");
      comment.className = "quick-comment";
      comment.textContent = item.comment;
      button.append(amount, comment);

      let pressTimer = 0;
      let pressStart = null;
      let longPressTriggered = false;

      function cancelPress() {
        if (pressTimer) window.clearTimeout(pressTimer);
        pressTimer = 0;
        button.classList.remove("is-holding");
      }

      button.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        longPressTriggered = false;
        pressStart = { x: event.clientX, y: event.clientY };
        button.classList.add("is-holding");
        pressTimer = window.setTimeout(() => {
          pressTimer = 0;
          longPressTriggered = true;
          button.classList.remove("is-holding");
          if (!window.confirm(t("confirmDeleteQuick", { label }))) return;
          recentItems = recentItems.filter((candidate) => candidate !== item);
          onDeleteRecent?.(item);
          renderQuickItems();
        }, 550);
      });

      button.addEventListener("pointerup", cancelPress);
      button.addEventListener("pointercancel", cancelPress);
      button.addEventListener("pointerleave", cancelPress);
      button.addEventListener("pointermove", (event) => {
        if (!pressStart) return;
        if (
          Math.hypot(
            event.clientX - pressStart.x,
            event.clientY - pressStart.y,
          ) > 8
        ) {
          cancelPress();
        }
      });
      button.addEventListener("contextmenu", (event) => event.preventDefault());
      button.onclick = (event) => {
        if (longPressTriggered) {
          event.preventDefault();
          longPressTriggered = false;
          return;
        }
        baseInput.value = String(item.base);
        commentInput.value = item.comment;
        if (item.comment) detailsSection.open = true;
        hideError();
        updatePreview();
      };
      quickList.append(button);
    }
  }

  renderQuickItems();

  baseInput.value = shift ? String(shift.base) : "";
  eventInput.value = event?.text || "";
  commentInput.value = shift?.comment || "";
  supplementInput.value =
    shift && shift.supplementMode !== "none"
      ? String(shift.supplementValue || "")
      : "";
  detailsSection.open = Boolean(
    shift && (shift.comment || shift.supplementMode !== "none"),
  );
  deleteButton.hidden = !shift && !event?.text;

  baseInput.oninput = () => {
    hideError();
    updatePreview();
  };
  eventInput.oninput = hideError;
  commentInput.oninput = hideError;
  supplementInput.oninput = () => {
    hideError();
    updatePreview();
  };

  form.onsubmit = (event) => {
    event.preventDefault();
    const parsedBase = parseIntegerField(baseInput.value);
    const hasBase = parsedBase !== null && parsedBase > 0;
    const eventText = eventInput.value.trim().slice(0, 120);
    if (!hasBase && !eventText) {
      showError(t("errorBase"));
      baseInput.focus();
      return;
    }
    if (!hasBase && shift) {
      showError(t("errorBase"));
      baseInput.focus();
      return;
    }
    let supplementValue = 0;
    if (hasBase && mode === "sum") {
      supplementValue = parseIntegerField(supplementInput.value);
      if (supplementValue === null) {
        showError(t("errorSupplement"));
        supplementInput.focus();
        return;
      }
    } else if (hasBase && mode === "percent") {
      supplementValue = parseIntegerField(supplementInput.value);
      if (supplementValue === null || supplementValue > 1000) {
        showError(t("errorPercent"));
        supplementInput.focus();
        return;
      }
    }
    onSave({
      base: hasBase ? parsedBase : 0,
      comment: hasBase ? commentInput.value.trim().slice(0, 200) : "",
      supplementMode: hasBase ? mode : "none",
      supplementValue: hasBase && mode !== "none" ? supplementValue : 0,
      event: eventText,
    });
    dialog.close();
  };

  deleteButton.onclick = () => {
    if (!window.confirm(t("confirmDelete", { date: formattedDate }))) return;
    onDelete();
    dialog.close();
  };
  byId("dayCancel").onclick = () => dialog.close();
  byId("dayDialogClose").onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    event.preventDefault();
    dialog.close();
  };
  dialog.onclick = (event) => {
    if (event.target === dialog) dialog.close();
  };

  setMode(mode);
  hideError();
  dialog.showModal();
}

export function openSettingsDialog({
  state,
  onTheme,
  onWeekend,
  onExport,
  onImport,
  onInstall,
  installed,
}) {
  const dialog = byId("settingsDialog");
  const themeButtons = [...document.querySelectorAll("#themeModes button")];
  const weekendButtons = [
    ...document.querySelectorAll("#weekendModes button"),
  ];
  const weekendWrap = byId("weekendValueWrap");
  const weekendInput = byId("weekendValueInput");
  const weekendUnit = byId("weekendUnit");
  const importInput = byId("importInput");
  const installButton = byId("installButton");

  let weekendMode = state.settings.weekendSupplement?.mode || "none";

  function setWeekendUI() {
    for (const button of weekendButtons) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.mode === weekendMode),
      );
    }
    weekendWrap.hidden = weekendMode === "none";
    weekendUnit.textContent = weekendMode === "percent" ? "%" : "₽";
  }

  for (const button of themeButtons) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.theme === state.settings.theme),
    );
    button.onclick = () => {
      for (const other of themeButtons) {
        other.setAttribute(
          "aria-pressed",
          String(other.dataset.theme === button.dataset.theme),
        );
      }
      onTheme(button.dataset.theme);
    };
  }

  for (const button of weekendButtons) {
    button.onclick = () => {
      weekendMode = button.dataset.mode;
      setWeekendUI();
      onWeekend(
        weekendMode,
        parseIntegerField(weekendInput.value) ?? 0,
      );
    };
  }

  weekendInput.value = String(state.settings.weekendSupplement?.value || "");
  weekendInput.oninput = () => {
    onWeekend(
      weekendMode,
      parseIntegerField(weekendInput.value) ?? 0,
    );
  };

  byId("exportButton").onclick = onExport;
  byId("importButton").onclick = () => importInput.click();
  importInput.onchange = async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    const text = await file.text().catch(() => "");
    importInput.value = "";
    const imported = await onImport(text);
    if (imported) dialog.close();
  };

  if (installed) {
    installButton.textContent = t("installInstalled");
    installButton.disabled = true;
    installButton.onclick = null;
  } else {
    installButton.textContent = t("install");
    installButton.disabled = false;
    installButton.onclick = onInstall;
  }

  const close = () => dialog.close();
  byId("settingsClose").onclick = close;
  byId("settingsCloseBottom").onclick = close;
  dialog.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  dialog.onclick = (event) => {
    if (event.target === dialog) close();
  };

  setWeekendUI();
  dialog.showModal();
}

export function openUpdateDialog({
  version,
  changes,
  applied,
  onApply,
  onLater,
}) {
  const dialog = byId("updateDialog");
  const title = byId("updateTitle");
  const versionElement = byId("updateVersion");
  const list = byId("updateChanges");
  const applyButton = byId("updateApply");
  const laterButton = byId("updateLater");

  title.textContent = t(applied ? "appUpdatedTitle" : "updateTitle");
  versionElement.textContent = version
    ? t("updateVersion", { version })
    : "";
  versionElement.hidden = !version;

  list.replaceChildren();
  const entries =
    Array.isArray(changes) && changes.length
      ? changes
      : [t("updateFallback")];
  for (const change of entries) {
    const item = document.createElement("li");
    item.textContent = change;
    list.append(item);
  }

  applyButton.textContent = t(applied ? "updateOk" : "updateApply");
  laterButton.textContent = t("updateLater");
  applyButton.onclick = () => {
    dialog.close();
    onApply?.();
  };
  laterButton.onclick = () => {
    dialog.close();
    onLater?.();
  };
  const close = () => {
    dialog.close();
    onLater?.();
  };
  byId("updateClose").onclick = close;
  dialog.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  dialog.onclick = (event) => {
    if (event.target === dialog) close();
  };

  dialog.showModal();
}

let toastTimer;
export function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3000);
}

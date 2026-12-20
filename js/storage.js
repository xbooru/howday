import { isValidDateKey, normalizeInteger } from "./calc.js";

export const STORAGE_KEY = "shift_tracker_v1";
export const CURRENT_VERSION = 1;

export function defaultState() {
  return {
    version: CURRENT_VERSION,
    settings: {
      theme: "light",
      locale: "ru",
      weekendSupplement: { mode: "none", value: 0 },
      paydayDay: 22,
      rates: { day: 0, night: 0 },
      schedulePreset: "2/2",
    },
    shifts: {},
    events: {},
    recent: [],
  };
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizeShift(shift) {
  if (!isPlainObject(shift)) return null;
  const base = normalizeInteger(shift.base);
  const mode = ["none", "sum", "percent"].includes(shift.supplementMode)
    ? shift.supplementMode
    : "none";
  let value = normalizeInteger(shift.supplementValue);
  if (mode === "percent") value = Math.min(value, 1000);
  const comment =
    typeof shift.comment === "string" ? shift.comment.trim().slice(0, 200) : "";
  const type = ["day", "night", "off"].includes(shift.type)
    ? shift.type
    : "day";
  return {
    type,
    base,
    supplementMode: mode,
    supplementValue: mode === "none" ? 0 : value,
    comment,
  };
}

function normalizeRecent(recent) {
  if (!Array.isArray(recent)) return [];
  const seen = new Set();
  const result = [];
  for (const item of recent) {
    if (!isPlainObject(item)) continue;
    const base = normalizeInteger(item.base);
    const comment =
      typeof item.comment === "string" ? item.comment.trim().slice(0, 200) : "";
    const key = `${base}\u0000${comment}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      base,
      comment,
      count: Math.max(1, normalizeInteger(item.count)),
      lastUsed: Number.isFinite(Number(item.lastUsed))
        ? Number(item.lastUsed)
        : 0,
    });
  }
  result.sort((a, b) => b.count - a.count || b.lastUsed - a.lastUsed);
  return result.slice(0, 12);
}

function normalizeEvent(value) {
  const source =
    typeof value === "string"
      ? value
      : isPlainObject(value) && typeof value.text === "string"
        ? value.text
        : "";
  const text = source.trim().slice(0, 120);
  return text ? { text } : null;
}

function normalizeSettings(settings) {
  const defaults = defaultState().settings;
  const source = isPlainObject(settings) ? settings : {};
  const ruleSource = isPlainObject(source.weekendSupplement)
    ? source.weekendSupplement
    : {};
  const ruleMode = ["none", "sum", "percent"].includes(ruleSource.mode)
    ? ruleSource.mode
    : "none";
  let ruleValue = normalizeInteger(ruleSource.value);
  if (ruleMode === "percent") ruleValue = Math.min(ruleValue, 1000);
  const ratesSource = isPlainObject(source.rates) ? source.rates : {};
  return {
    ...defaults,
    ...source,
    theme: ["light", "dark"].includes(source.theme)
      ? source.theme
      : defaults.theme,
    locale: typeof source.locale === "string" ? source.locale : defaults.locale,
    weekendSupplement: {
      mode: ruleMode,
      value: ruleValue,
    },
    paydayDay: Math.min(
      31,
      Math.max(1, normalizeInteger(source.paydayDay ?? defaults.paydayDay) || 1),
    ),
    rates: {
      day: normalizeInteger(ratesSource.day),
      night: normalizeInteger(ratesSource.night),
    },
    schedulePreset:
      typeof source.schedulePreset === "string"
        ? source.schedulePreset
        : defaults.schedulePreset,
  };
}

export function migrateState(raw) {
  if (!isPlainObject(raw)) throw new Error("bad state");
  if (!raw.version) {
    raw = { ...defaultState(), ...raw, version: CURRENT_VERSION };
  }
  if (Number(raw.version) > CURRENT_VERSION) {
    throw new Error("state version is newer than app");
  }
  // Версия 0 → 1: старый формат не использовался в HowDay, но оставляем точку расширения.
  if (Number(raw.version) < CURRENT_VERSION) {
    raw = { ...raw, version: CURRENT_VERSION };
  }

  const shifts = {};
  if (isPlainObject(raw.shifts)) {
    for (const [key, value] of Object.entries(raw.shifts)) {
      if (!isValidDateKey(key)) continue;
      const shift = normalizeShift(value);
      if (shift) shifts[key] = shift;
    }
  }

  const events = {};
  if (isPlainObject(raw.events)) {
    for (const [key, value] of Object.entries(raw.events)) {
      if (!isValidDateKey(key)) continue;
      const event = normalizeEvent(value);
      if (event) events[key] = event;
    }
  }

  return {
    version: CURRENT_VERSION,
    settings: normalizeSettings(raw.settings),
    shifts,
    events,
    recent: normalizeRecent(raw.recent),
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return migrateState(JSON.parse(raw));
  } catch (error) {
    console.warn("HowDay: не удалось загрузить данные", error);
    return defaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.warn("HowDay: не удалось сохранить данные", error);
    return false;
  }
}

export function exportState(state) {
  return JSON.stringify(state, null, 2);
}

export function importState(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("invalid json");
  }
  return migrateState(raw);
}

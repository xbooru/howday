export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Праздники — базовый список для 2026–2027. Его можно обновлять в одном месте.
const HOLIDAYS = new Set([
  "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04",
  "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08",
  "2026-02-23", "2026-03-08", "2026-05-01", "2026-05-09",
  "2026-06-12", "2026-11-04", "2026-12-31",
  "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04",
  "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08",
  "2027-02-22", "2027-02-23", "2027-03-08", "2027-05-01",
  "2027-05-03", "2027-05-09", "2027-05-10", "2027-06-12",
  "2027-06-14", "2027-11-04", "2027-11-05", "2027-12-31",
]);

export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isValidDateKey(key) {
  if (typeof key !== "string" || !DATE_RE.test(key)) return false;
  const date = parseDateKey(key);
  return toDateKey(date) === key;
}

export function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function isWeekend(key) {
  const day = parseDateKey(key).getDay();
  return day === 0 || day === 6;
}

export function isHoliday(key) {
  return HOLIDAYS.has(key);
}

export function isRedDay(key) {
  return isWeekend(key) || isHoliday(key);
}

export function normalizeInteger(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number)) : 0;
}

export function manualSupplementAmount(base, mode, value) {
  const amount = normalizeInteger(value);
  if (mode === "sum") return amount;
  if (mode === "percent") {
    return Math.round((normalizeInteger(base) * Math.min(amount, 1000)) / 100);
  }
  return 0;
}

export function autoSupplementAmount(settings, dateKey, base) {
  if (!isRedDay(dateKey)) return 0;
  const rule = settings?.weekendSupplement;
  if (!rule || rule.mode === "none") return 0;
  return manualSupplementAmount(base, rule.mode, rule.value);
}

export function daySummary(state, dateKey) {
  const shift = state?.shifts?.[dateKey];
  if (!shift) {
    return {
      hasShift: false,
      base: 0,
      manual: 0,
      auto: 0,
      total: 0,
      shift: null,
    };
  }
  const base = normalizeInteger(shift.base);
  const manual = manualSupplementAmount(
    base,
    shift.supplementMode,
    shift.supplementValue,
  );
  const auto = autoSupplementAmount(state.settings, dateKey, base);
  return {
    hasShift: true,
    base,
    manual,
    auto,
    total: base + manual + auto,
    shift,
  };
}

export function monthSummary(state, year, monthIndex) {
  let total = 0;
  let count = 0;
  const days = daysInMonth(year, monthIndex);
  for (let day = 1; day <= days; day += 1) {
    const key = toDateKey(new Date(year, monthIndex, day));
    const summary = daySummary(state, key);
    if (summary.hasShift) {
      total += summary.total;
      if (summary.base > 0) count += 1;
    }
  }
  return { total, count };
}

export function formatMoney(value, locale = "ru-RU") {
  const number = Number(value) || 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(number);
}

export function formatPercent(value) {
  return `${normalizeInteger(value)}%`;
}

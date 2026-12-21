export const dictionaries = {
  ru: {
    locale: "ru-RU",
    appTitle: "График смен",
    prevMonth: "Предыдущий месяц",
    nextMonth: "Следующий месяц",
    prevYear: "Предыдущий год",
    nextYear: "Следующий год",
    addShift: "Добавить смену",
    settings: "Настройки",
    today: "Сегодня",
    legendShift: "Смена",
    monthTotal: "За месяц",
    shiftsCount: "Смен: {count}",
    quickPick: "Быстрый выбор",
    detailsToggle: "Добавить детали",
    baseLabel: "Сумма за день",
    eventLabel: "Событие",
    eventPlaceholder: "например, день рождения",
    commentLabel: "Комментарий",
    commentPlaceholder: "например, на двух",
    supplement: "Доплата",
    supplementNone: "Нет",
    supplementSum: "Сумма",
    supplementPercent: "Процент",
    autoWeekend: "Выходной или праздник: автодоплата {value}",
    autoWeekendAmount:
      "Выходной или праздник: автодоплата {value} — {amount}",
    total: "Итого",
    delete: "Удалить",
    cancel: "Отмена",
    save: "Сохранить",
    close: "Закрыть",
    errorBase: "Введите сумму больше нуля, целыми рублями.",
    errorSupplement: "Введите сумму целым числом.",
    errorPercent: "Введите процент от 0 до 1000.",
    confirmDelete: "Удалить запись за {date}?",
    confirmDeleteQuick: "Удалить «{label}» из быстрого выбора?",
    settingsTitle: "Настройки",
    theme: "Тема",
    themeLight: "Светлая",
    themeDark: "Тёмная",
    weekendRule: "Доплата за выходные и праздники",
    weekendNone: "Нет",
    weekendSum: "Сумма",
    weekendPercent: "Процент",
    weekendValue: "Размер доплаты",
    exportData: "Экспорт JSON",
    importData: "Импорт JSON",
    importConfirm: "Импорт заменит текущие данные. Продолжить?",
    importError: "Не удалось прочитать файл.",
    importSuccess: "Данные импортированы.",
    install: "Установить приложение",
    installInstructions:
      "Android: меню браузера → «Установить приложение». iPhone: Safari → «Поделиться» → «На экран „Домой“».",
    installInstalled: "Приложение установлено",
    aboutBrand: "HowDay v {version} · График смен",
    storageError: "Не удалось сохранить данные.",
    todaySupplement: "+ {amount}",
    monthShiftsAria: "Смен за месяц: {count}",
    updateAvailable: "Доступно обновление",
    updateTitle: "Доступно обновление",
    appUpdatedTitle: "Приложение обновлено",
    updateVersion: "Версия {version}",
    updateChangesTitle: "Что изменилось",
    updateFallback: "Улучшения и исправления.",
    updateApply: "Применить",
    updateLater: "Позже",
    updateOk: "Понятно",
    months: [
      "январь",
      "февраль",
      "март",
      "апрель",
      "май",
      "июнь",
      "июль",
      "август",
      "сентябрь",
      "октябрь",
      "ноябрь",
      "декабрь",
    ],
    weekdaysShort: ["пн", "вт", "ср", "чт", "пт", "сб", "вс"],
  },
};

let currentLocale = "ru";

export function setLocale(locale) {
  if (dictionaries[locale]) currentLocale = locale;
}

export function getLocale() {
  return currentLocale;
}

export function localeTag() {
  return dictionaries[currentLocale].locale;
}

export function weekdaysShort() {
  return dictionaries[currentLocale].weekdaysShort;
}

export function monthName(monthIndex) {
  return dictionaries[currentLocale].months[monthIndex] ?? "";
}

export function t(key, params = {}) {
  const dictionary = dictionaries[currentLocale] || dictionaries.ru;
  const raw = dictionary[key] ?? key;
  return String(raw).replace(/\{(\w+)\}/g, (_, name) =>
    params[name] === undefined ? "" : String(params[name]),
  );
}

const button = document.getElementById("installButton");
const hint = document.getElementById("installHint");

const ua = navigator.userAgent || "";
const isIOS =
  /iphone|ipad|ipod/i.test(ua) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const inAppBrowser =
  /;\s*wv\)|Telegram|VKAndroid|OKApp|Instagram|FBAN|FBAV|WhatsApp/i.test(ua);
const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

if (isStandalone) {
  window.location.replace(new URL("app/", window.location.href).href);
}

let deferredPrompt = null;

function instructions() {
  if (isIOS) {
    return "В Safari нажмите «Поделиться» → «На экран „Домой“» → «Добавить».";
  }
  if (inAppBrowser) {
    return "Ссылка открыта во встроенном браузере. Откройте её в Chrome или Safari и нажмите «Установить приложение».";
  }
  return "В меню браузера выберите «Установить приложение».";
}

function showHint(message) {
  hint.textContent = message;
  hint.hidden = false;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPrompt = event;
});

window.addEventListener("appinstalled", () => {
  deferredPrompt = null;
  button.disabled = true;
  button.textContent = "Приложение установлено";
  showHint("Открываем календарь…");
  setTimeout(() => {
    window.location.href = "app/";
  }, 500);
});

if (isStandalone) {
  // Установленное приложение сразу уходит в календарь.
} else {
  button.addEventListener("click", async () => {
    if (deferredPrompt) {
      const prompt = deferredPrompt;
      deferredPrompt = null;
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice?.outcome !== "accepted") {
          showHint("Установка отменена. Можно установить позже из меню браузера.");
        }
      } catch (error) {
        showHint(instructions());
      }
      return;
    }
    showHint(instructions());
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js", {
        scope: "./",
        updateViaCache: "none",
      });
      registration.update().catch(() => {});
    } catch (error) {
      console.warn("HowDay: service worker не зарегистрирован", error);
    }
  });
}

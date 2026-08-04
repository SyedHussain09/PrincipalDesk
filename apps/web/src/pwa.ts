import { registerSW } from "virtual:pwa-register";

const updateIntervalMs = 60_000;
const hadServiceWorkerController =
  "serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller);
let reloadInProgress = false;

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadServiceWorkerController || reloadInProgress) return;
    reloadInProgress = true;
    window.location.reload();
  });
}

export const updateServiceWorker = registerSW({
  immediate: true,
  onRegisteredSW(_serviceWorkerUrl, registration) {
    if (!registration) return;

    const checkForUpdate = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      void registration.update();
    };

    window.addEventListener("focus", checkForUpdate);
    window.addEventListener("online", checkForUpdate);
    document.addEventListener("visibilitychange", checkForUpdate);
    window.setInterval(checkForUpdate, updateIntervalMs);
    checkForUpdate();
  },
  onNeedRefresh() {
    void updateServiceWorker(true);
  },
  onRegisterError(error) {
    if (import.meta.env.DEV) console.warn("PWA registration failed", error);
  }
});

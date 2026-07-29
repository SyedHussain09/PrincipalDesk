import { registerSW } from "virtual:pwa-register";

export const updateServiceWorker = registerSW({
  immediate: true,
  onRegisterError(error) {
    if (import.meta.env.DEV) console.warn("PWA registration failed", error);
  }
});

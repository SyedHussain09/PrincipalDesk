import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { productConfig, type ProductLocale } from "@nizamhq/config";
import { en, ur } from "./resources";

export const resources = {
  en: { translation: en },
  ur: { translation: ur }
} as const;

export const localization = i18n.createInstance();

void localization.use(initReactI18next).init({
  resources,
  lng: productConfig.defaultLocale,
  fallbackLng: productConfig.defaultLocale,
  interpolation: { escapeValue: false },
  returnNull: false
});

export function setDocumentLocale(locale: ProductLocale): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ur" ? "rtl" : "ltr";
  document.body.dataset.locale = locale;
}

export async function changeLocale(locale: ProductLocale): Promise<void> {
  setDocumentLocale(locale);
  await localization.changeLanguage(locale);
}

export { en, ur };

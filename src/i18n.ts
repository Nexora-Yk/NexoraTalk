import { english } from "./locales/en";
import { indonesian } from "./locales/id";

export type AppLanguage = "id" | "en";

const LANGUAGE_STORAGE_KEY = "maam_language";
const TRANSLATIONS: Record<AppLanguage, Readonly<Record<string, string>>> = {
  id: indonesian,
  en: english,
};

function loadLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === "id" || saved === "en") return saved;
  } catch {
  }
  return "id";
}

let language = loadLanguage();
document.documentElement.lang = language;

export function getLanguage(): AppLanguage {
  return language;
}

export function setLanguage(next: AppLanguage): void {
  language = next;
  document.documentElement.lang = next;
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
  } catch {
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type MessageValue = string | number | boolean | null | undefined;

function interpolate(message: string, values: MessageValue[]): string {
  if (values.length === 0) return message;
  return message.replace(/\{(\d+)\}/g, (placeholder, index) =>
    Number(index) < values.length ? String(values[Number(index)]) : placeholder
  );
}

export function t(source: string, ...values: MessageValue[]): string {
  const table = TRANSLATIONS[language];
  const message = Object.hasOwn(table, source) ? table[source] : source;
  return interpolate(message, values);
}

export function tHtml(source: string, ...values: MessageValue[]): string {
  const table = TRANSLATIONS[language];
  const message = Object.hasOwn(table, source) ? escapeHtml(table[source]) : source;
  return interpolate(message, values);
}

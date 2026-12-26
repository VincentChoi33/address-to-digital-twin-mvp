export type Language = "ko" | "en";
export const LANGUAGE_KEY = "addressTwin.language";

export function chooseLanguage(requested: string | null, saved: string | null, browser: string): Language {
  if (requested === "ko" || requested === "en") return requested;
  if (saved === "ko" || saved === "en") return saved;
  return /^ko(?:-|$)/i.test(browser) ? "ko" : "en";
}

// The app has one active view. Core data and solver state never depend on this setting.
let active: Language = "ko";
export function setLanguage(language: Language): void { active = language; }
export function currentLanguage(): Language { return active; }
export function t(ko: string, en: string): string { return active === "ko" ? ko : en; }
export function samplePrompt(): string {
  return t("사당동 317-6번지 디지털 트윈 만들어줘", "317-6 Sadang-dong, Dongjak-gu, Seoul");
}

export function initLanguage(): void {
  let saved: string | null = null;
  try { saved = localStorage.getItem(LANGUAGE_KEY); } catch { /* optional preference */ }
  setLanguage(chooseLanguage(new URL(location.href).searchParams.get("lang"), saved, navigator.language));
}

export function toggleLanguage(): void {
  setLanguage(active === "en" ? "ko" : "en");
  try { localStorage.setItem(LANGUAGE_KEY, active); } catch { /* current tab only */ }
  const url = new URL(location.href);
  url.searchParams.set("lang", active);
  history.replaceState(history.state, "", url);
}

// Only translate marked leaf nodes. Do not replace controls, the canvas or user input.
export function updateLabels(root: HTMLElement): void {
  document.documentElement.lang = active;
  document.title = t("주소 → 디지털 트윈 · 침수 시뮬레이터", "Seoul flood preview · Address to Digital Twin");
  for (const node of root.querySelectorAll<HTMLElement>("[data-en]")) {
    node.dataset.ko ??= node.textContent || "";
    node.textContent = t(node.dataset.ko, node.dataset.en!);
  }
  for (const node of root.querySelectorAll<HTMLElement>("[data-aria-en]")) {
    node.dataset.ariaKo ??= node.getAttribute("aria-label") || "";
    node.setAttribute("aria-label", t(node.dataset.ariaKo, node.dataset.ariaEn!));
  }
}

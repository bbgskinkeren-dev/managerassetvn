// Tema tampilan (PRD 4.16). Pilihan disimpan per browser di cookie `theme`; murni, bisa diuji tanpa browser.
export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_COOKIE = "theme";
export const THEME_LABEL: Record<Theme, string> = { light: "Terang", dark: "Gelap" };

/** Nilai tak dikenal / kosong (termasuk "system" lama) = terang. */
export const normalizeTheme = (v: unknown): Theme => (v === "dark" ? "dark" : "light");

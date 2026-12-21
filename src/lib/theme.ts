// Tema tampilan (PRD 4.16). Pilihan disimpan per browser di cookie `theme`; murni, bisa diuji tanpa browser.
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_COOKIE = "theme";
export const THEME_LABEL: Record<Theme, string> = { light: "Terang", dark: "Gelap", system: "Ikuti sistem" };

/** Nilai tak dikenal / kosong = terang (default). */
export const normalizeTheme = (v: unknown): Theme => (THEMES as readonly unknown[]).includes(v) ? (v as Theme) : "light";

/** Apakah mode gelap harus aktif, diberi pilihan + preferensi sistem perangkat. */
export const isDarkNow = (mode: Theme, systemDark: boolean): boolean => mode === "dark" || (mode === "system" && systemDark);

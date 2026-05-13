import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const themeStorageKey = "ai-image-theme";
const legacyThemeStorageKey = "tutujin-theme";

function migrateThemeStorageKey() {
  if (typeof window === "undefined") {
    return;
  }

  const nextValue = window.localStorage.getItem(themeStorageKey);

  if (nextValue !== null) {
    return;
  }

  const legacyValue = window.localStorage.getItem(legacyThemeStorageKey);

  if (legacyValue !== null) {
    window.localStorage.setItem(themeStorageKey, legacyValue);
  }
}

migrateThemeStorageKey();

export type ThemeMode = "dark" | "light" | "system";

type ThemeState = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  resolveIsLight: () => boolean;
  syncToDocument: () => void;
};

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      mode: "dark",
      setMode: (mode) => {
        set({ mode });
        get().syncToDocument();
      },
      resolveIsLight: () => {
        const mode = get().mode;
        if (mode === "light") {
          return true;
        }
        if (mode === "dark") {
          return false;
        }
        return window.matchMedia("(prefers-color-scheme: light)").matches;
      },
      syncToDocument: () => {
        const isLight = get().resolveIsLight();
        document.documentElement.classList.toggle("light", isLight);
        document.documentElement.style.colorScheme = isLight ? "light" : "dark";
      }
    }),
    {
      name: themeStorageKey,
      storage: createJSONStorage(() => window.localStorage)
    },
  ),
);

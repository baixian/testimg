import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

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
      name: "tutujin-theme",
      storage: createJSONStorage(() => window.localStorage)
    },
  ),
);

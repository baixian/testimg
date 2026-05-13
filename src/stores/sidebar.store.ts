import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const sidebarStorageKey = "ai-image-sidebar-collapsed";
const legacySidebarStorageKey = "tutujin-sidebar-collapsed";

function migrateSidebarStorageKey() {
  if (typeof window === "undefined") {
    return;
  }

  const nextValue = window.localStorage.getItem(sidebarStorageKey);

  if (nextValue !== null) {
    return;
  }

  const legacyValue = window.localStorage.getItem(legacySidebarStorageKey);

  if (legacyValue !== null) {
    window.localStorage.setItem(sidebarStorageKey, legacyValue);
  }
}

migrateSidebarStorageKey();

type SidebarState = {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggle: () => void;
};

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set, get) => ({
      collapsed: false,
      setCollapsed: (collapsed) => set({ collapsed }),
      toggle: () => set({ collapsed: !get().collapsed })
    }),
    {
      name: sidebarStorageKey,
      storage: createJSONStorage(() => window.localStorage)
    },
  ),
);

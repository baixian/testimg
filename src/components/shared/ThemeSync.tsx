import { useEffect } from "react";
import { useThemeStore } from "@/stores/theme.store";

export function ThemeSync() {
  const syncToDocument = useThemeStore((state) => state.syncToDocument);

  useEffect(() => {
    syncToDocument();
  }, [syncToDocument]);

  return null;
}

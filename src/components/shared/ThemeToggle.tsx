import { Monitor, Moon, SunMedium } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { type ThemeMode, useThemeStore } from "@/stores/theme.store";

const options: Array<{ value: ThemeMode; label: string; icon: typeof Moon }> = [
  { value: "dark", label: "暗", icon: Moon },
  { value: "light", label: "亮", icon: SunMedium },
  { value: "system", label: "系统", icon: Monitor }
];

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const mode = useThemeStore((state) => state.mode);
  const setMode = useThemeStore((state) => state.setMode);

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border border-ink-border bg-ink-elevated/70 p-1 shadow-card backdrop-blur",
        compact && "w-full justify-between",
      )}
    >
      {options.map(({ value, label, icon: Icon }) => {
        const active = mode === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs transition-all duration-200 ease-layout",
              active
                ? "bg-accent text-black shadow-glow"
                : "text-ink-sub hover:bg-ink-surface hover:text-ink-text",
            )}
          >
            <Icon size={14} />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}

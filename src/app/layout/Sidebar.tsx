import {
  Activity,
  Bookmark,
  ChevronsLeft,
  ChevronRight,
  History,
  Images,
  Monitor,
  Moon,
  Settings,
  SunMedium
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { scenes } from "@/features/scenes/scene-config";
import { cn } from "@/lib/utils/cn";
import { useSidebarStore } from "@/stores/sidebar.store";
import { type ThemeMode, useThemeStore } from "@/stores/theme.store";

function getThemeLabel(mode: ThemeMode) {
  if (mode === "light") {
    return "亮色";
  }
  if (mode === "system") {
    return "跟随系统";
  }
  return "暗色";
}

function getNextThemeMode(mode: ThemeMode): ThemeMode {
  if (mode === "dark") {
    return "light";
  }
  if (mode === "light") {
    return "system";
  }
  return "dark";
}

function getThemeIcon(mode: ThemeMode) {
  if (mode === "light") {
    return SunMedium;
  }
  if (mode === "system") {
    return Monitor;
  }
  return Moon;
}

function SideLink({
  to,
  label,
  collapsed,
  icon
}: {
  to: string;
  label: string;
  collapsed: boolean;
  icon: React.ReactNode;
}) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex items-center rounded-ctrl text-sm transition-colors",
          collapsed ? "mx-auto h-10 w-10 justify-center" : "gap-2 px-3 py-2",
          isActive
            ? "bg-ink-elevated text-ink-text"
            : "text-ink-sub hover:bg-ink-elevated hover:text-ink-text",
        )
      }
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
    >
      <span className="shrink-0">{icon}</span>
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  );
}

function SceneLink({
  scene,
  collapsed
}: {
  scene: (typeof scenes)[number];
  collapsed: boolean;
}) {
  const Icon = scene.icon;

  return (
    <NavLink
      to={`/app/${scene.id}`}
      title={collapsed ? scene.name : undefined}
      aria-label={collapsed ? scene.name : undefined}
      className={({ isActive }) =>
        cn(
          "relative flex items-center rounded-ctrl text-[13px] transition-all duration-200 ease-layout",
          collapsed ? "mx-auto h-10 w-10 justify-center" : "gap-2 px-3 py-1.5",
          isActive
            ? "bg-ink-elevated text-ink-text"
            : "text-ink-sub hover:bg-ink-elevated/60 hover:text-ink-text",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && !collapsed ? (
            <span
              aria-hidden="true"
              className="absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-full bg-accent"
            />
          ) : null}
          <Icon size={collapsed ? 16 : 14} className="shrink-0" />
          {!collapsed ? <span className="truncate">{scene.name}</span> : null}
        </>
      )}
    </NavLink>
  );
}

export function Sidebar() {
  const collapsed = useSidebarStore((state) => state.collapsed);
  const toggle = useSidebarStore((state) => state.toggle);
  const themeMode = useThemeStore((state) => state.mode);
  const setThemeMode = useThemeStore((state) => state.setMode);
  const nextThemeMode = getNextThemeMode(themeMode);
  const themeLabel = getThemeLabel(themeMode);
  const nextThemeLabel = getThemeLabel(nextThemeMode);
  const ThemeIcon = getThemeIcon(themeMode);

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-20 flex h-screen border-r border-ink-border bg-ink-surface transition-[width] duration-300 ease-out",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <div className="flex h-full w-full flex-col">
        <header className="border-b border-ink-border">
          <div className="flex w-full flex-col">
            <div
              className={cn(
                "flex h-16 w-full items-center",
                collapsed ? "justify-center px-0" : "justify-between px-3",
              )}
            >
              <NavLink
                to="/"
                aria-label="返回主页"
                title={collapsed ? "AI生图 · 返回主页" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-ctrl transition-colors hover:bg-ink-elevated/60",
                  collapsed ? "p-2" : "flex-1 px-2 py-1.5",
                )}
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-accent/35 bg-accent/10 text-[12px] font-semibold tracking-[0.08em] text-accent">
                  AI
                </span>
                {!collapsed ? (
                  <span className="font-display text-[18px] font-semibold tracking-[-0.03em] text-ink-text">
                    AI生图
                  </span>
                ) : null}
              </NavLink>

              {!collapsed ? (
                <button
                  type="button"
                  onClick={toggle}
                  className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-ctrl text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text"
                  aria-label="折叠侧栏"
                  title="折叠侧栏"
                >
                  <ChevronsLeft size={16} />
                </button>
              ) : null}
            </div>
            {collapsed ? (
              <div className="flex items-center justify-center pb-2">
                <button
                  type="button"
                  onClick={toggle}
                  className="inline-flex h-8 w-10 items-center justify-center rounded-ctrl text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text"
                  aria-label="展开侧栏"
                  title="展开侧栏"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <div className={cn("flex-1 overflow-y-auto overflow-x-hidden py-4", collapsed ? "px-2" : "px-3")}>
          {!collapsed ? (
            <p className="px-3 pb-2 pt-2 text-[10px] uppercase tracking-[0.2em] text-ink-muted">场景</p>
          ) : null}
          <nav className="space-y-1">
            {scenes.map((scene) => (
              <SceneLink key={scene.id} scene={scene} collapsed={collapsed} />
            ))}
          </nav>
        </div>

        <footer className={cn("space-y-1 border-t border-ink-border", collapsed ? "p-2" : "p-3")}>
          <SideLink
            to="/history"
            label="历史记录"
            collapsed={collapsed}
            icon={<History size={collapsed ? 16 : 14} />}
          />
          <SideLink
            to="/gallery"
            label="灵感画廊"
            collapsed={collapsed}
            icon={<Images size={collapsed ? 16 : 14} />}
          />
          <SideLink
            to="/library"
            label="我的提示词"
            collapsed={collapsed}
            icon={<Bookmark size={collapsed ? 16 : 14} />}
          />
          <SideLink
            to="/settings/logs"
            label="调用日志"
            collapsed={collapsed}
            icon={<Activity size={collapsed ? 16 : 14} />}
          />
          <SideLink
            to="/settings"
            label="设置"
            collapsed={collapsed}
            icon={<Settings size={collapsed ? 16 : 14} />}
          />
          <div className={cn(collapsed ? "flex justify-center pt-1" : "border-t border-ink-border/50 pt-1")}>
            <button
              type="button"
              onClick={() => setThemeMode(nextThemeMode)}
              title={`切换到${nextThemeLabel}`}
              aria-label={`主题：${themeLabel}，点击切换到${nextThemeLabel}`}
              className={cn(
                "rounded-ctrl text-sm text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text",
                collapsed ? "inline-flex h-10 w-10 items-center justify-center" : "flex w-full items-center gap-2 px-3 py-2",
              )}
            >
              <ThemeIcon size={collapsed ? 16 : 14} />
              {!collapsed ? <span className="flex-1 text-left">主题：{themeLabel}</span> : null}
            </button>
          </div>
        </footer>
      </div>
    </aside>
  );
}

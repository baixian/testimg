import { Outlet, useLocation } from "react-router-dom";
import { ThemeSync } from "@/components/shared/ThemeSync";
import { Sidebar } from "@/app/layout/Sidebar";
import { TopWarningBar } from "@/app/layout/TopWarningBar";
import { cn } from "@/lib/utils/cn";
import { useSettingsStore } from "@/stores/settings.store";
import { useSidebarStore } from "@/stores/sidebar.store";

const warningFreeRoutes = new Set(["/", "/settings"]);

export function AppShell() {
  const location = useLocation();
  const collapsed = useSidebarStore((state) => state.collapsed);
  const hasValidConfig = useSettingsStore((state) => state.hasValidConfig());
  const shouldShowWarning =
    !hasValidConfig && !warningFreeRoutes.has(location.pathname);

  return (
    <div className="min-h-screen bg-ink-bg text-ink-text">
      <ThemeSync />
      <div className="pointer-events-none fixed inset-0 bg-hero-radial opacity-90" />
      <div className="pointer-events-none fixed inset-0 bg-grid-fine bg-grid [mask-image:radial-gradient(circle_at_center,white,transparent_78%)]" />
      <Sidebar />
      <main
        className={cn(
          "relative min-h-screen transition-[margin] duration-300 ease-layout",
          collapsed ? "ml-16" : "ml-60",
        )}
      >
        {shouldShowWarning ? <TopWarningBar /> : null}
        <Outlet />
      </main>
    </div>
  );
}

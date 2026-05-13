import { Suspense, lazy } from "react";
import { Navigate, createBrowserRouter } from "react-router-dom";
import { AppShell } from "@/app/layout/AppShell";
import { GlobalLoadingScreen } from "@/components/shared/GlobalLoadingScreen";

const HomePage = lazy(() =>
  import("@/pages/HomePage").then((module) => ({ default: module.HomePage })),
);
const GeneratorPage = lazy(() =>
  import("@/pages/GeneratorPage").then((module) => ({
    default: module.GeneratorPage
  })),
);
const HistoryPage = lazy(() =>
  import("@/pages/HistoryPage").then((module) => ({ default: module.HistoryPage })),
);
const SettingsPage = lazy(() =>
  import("@/pages/SettingsPage").then((module) => ({ default: module.SettingsPage })),
);
const LibraryListPage = lazy(() =>
  import("@/pages/LibraryListPage").then((module) => ({
    default: module.LibraryListPage
  })),
);
const GalleryPage = lazy(() =>
  import("@/pages/GalleryPage").then((module) => ({ default: module.GalleryPage })),
);
const ApiCallLogsPage = lazy(() =>
  import("@/pages/ApiCallLogsPage").then((module) => ({
    default: module.ApiCallLogsPage
  })),
);

function PendingView() {
  return <GlobalLoadingScreen />;
}

function withSuspense(node: React.ReactNode) {
  return <Suspense fallback={<PendingView />}>{node}</Suspense>;
}

const routerBasename = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";

export const router = createBrowserRouter(
  [
    {
      path: "/",
      element: <AppShell />,
      children: [
        {
          index: true,
          element: withSuspense(<HomePage />)
        },
        {
          path: "app/:sceneId",
          element: withSuspense(<GeneratorPage />)
        },
        {
          path: "history",
          element: withSuspense(<HistoryPage />)
        },
        {
          path: "settings",
          element: withSuspense(<SettingsPage />)
        },
        {
          path: "settings/logs",
          element: withSuspense(<ApiCallLogsPage />)
        },
        {
          path: "library",
          element: withSuspense(<LibraryListPage />)
        },
        {
          path: "gallery",
          element: withSuspense(<GalleryPage />)
        },
        {
          path: "*",
          element: <Navigate to="/" replace />
        }
      ]
    }
  ],
  {
    basename: routerBasename,
  },
);

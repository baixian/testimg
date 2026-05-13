import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  Database,
  Download,
  Eye,
  EyeOff,
  Info,
  LoaderCircle,
  Lock,
  SlidersVertical,
  Trash2,
  Upload,
  Zap
} from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import type { ApiCallLogRecord, GenerationRecord, PromptTemplateRecord } from "@/db/schema";
import { db } from "@/db";
import { getSceneById } from "@/features/scenes/scene-config";
import {
  getBrowserRequestUrl,
  normalizeBrowserFetchError,
  resolveImagesEndpoint
} from "@/lib/api/browser-request";
import {
  countOptions,
  defaultGenerationSettings,
  imageModelOptions,
  qualityOptions,
  sizeOptions,
  type DefaultGenerationSettings
} from "@/lib/generation-options";
import { cn } from "@/lib/utils/cn";
import { defaultApiBaseUrl, useSettingsStore } from "@/stores/settings.store";

type StorageLevel = "ok" | "warning" | "critical" | "unknown";

type StorageSnapshot = {
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  level: StorageLevel;
};

type BackupPayload = {
  version: 1;
  exportedAt: number;
  settings: {
    apiBaseUrl: string;
    model: (typeof imageModelOptions)[number];
    defaultGeneration: DefaultGenerationSettings;
  };
  generations: Omit<GenerationRecord, "id">[];
  userPrompts: Omit<PromptTemplateRecord, "id">[];
  apiCallLogs: ApiCallLogRecord[];
};

type ConnectionTestResult = {
  status: "idle" | "testing" | "ok" | "error";
  latencyMs: number;
  errorMessage: string;
};

type BalanceResult = {
  remainingUsd: number | null;
  totalUsd: number | null;
  usedUsd: number;
  fetchedAt: number;
};

const emptyStorageSnapshot: StorageSnapshot = {
  usageBytes: 0,
  quotaBytes: 0,
  percentUsed: 0,
  level: "unknown"
};

const emptyConnectionResult: ConnectionTestResult = {
  status: "idle",
  latencyMs: 0,
  errorMessage: ""
};

function SettingsSection({
  title,
  description,
  icon,
  children
}: {
  title: string;
  description?: ReactNode;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-ink-border bg-ink-elevated p-6 space-y-5">
      <header className="flex items-start gap-3">
        <div className="mt-0.5 text-ink-sub">{icon}</div>
        <div className="flex-1">
          <h2 className="text-base font-semibold text-ink-text">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-ink-sub">{description}</p> : null}
        </div>
      </header>
      {children}
    </section>
  );
}

function Field({
  label,
  helper,
  children
}: {
  label: string;
  helper?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink-text">{label}</label>
      {children}
      {helper ? <p className="text-xs text-ink-sub">{helper}</p> : null}
    </div>
  );
}

function ActionRow({
  title,
  description,
  action
}: {
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <div className="flex h-14 items-center justify-between gap-4 border-b border-ink-border last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink-text">{title}</p>
        <p className="truncate text-xs text-ink-sub">{description}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function formatStorageSize(bytes: number) {
  if (bytes <= 0) {
    return "0.0 MB";
  }

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function readStorageSnapshot(): Promise<StorageSnapshot> {
  if (typeof navigator === "undefined" || typeof navigator.storage?.estimate !== "function") {
    return emptyStorageSnapshot;
  }

  try {
    const estimate = await navigator.storage.estimate();
    const usageBytes = estimate.usage ?? 0;
    const quotaBytes = estimate.quota ?? 0;

    if (!quotaBytes) {
      return {
        usageBytes,
        quotaBytes,
        percentUsed: 0,
        level: "unknown"
      };
    }

    const percentUsed = (usageBytes / quotaBytes) * 100;
    let level: StorageLevel = "ok";

    if (percentUsed >= 85) {
      level = "critical";
    } else if (percentUsed >= 60) {
      level = "warning";
    }

    return {
      usageBytes,
      quotaBytes,
      percentUsed,
      level
    };
  } catch {
    return emptyStorageSnapshot;
  }
}

function downloadJson(filename: string, payload: BackupPayload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(href);
}

function normalizeApiRoot(apiBaseUrl: string) {
  const normalized = apiBaseUrl.trim().replace(/\/+$/, "");
  return normalized.replace(/\/v1$/i, "");
}

function formatDateForApi(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function fetchBalance(apiBaseUrl: string, apiKey: string): Promise<BalanceResult> {
  const root = normalizeApiRoot(apiBaseUrl);

  if (!root) {
    throw new Error("Base URL 不能为空");
  }

  if (!apiKey.trim()) {
    throw new Error("API Key 不能为空");
  }

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json"
  };
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now);
  end.setDate(end.getDate() + 1);

  const subscriptionResponse = await fetch(
    getBrowserRequestUrl(`${root}/v1/dashboard/billing/subscription`),
    {
      method: "GET",
      headers
    }
  );

  if (!subscriptionResponse.ok) {
    const errorMessage = await readJsonError(subscriptionResponse);
    throw new Error(errorMessage || `订阅查询失败：HTTP ${subscriptionResponse.status}`);
  }

  const subscriptionJson = await subscriptionResponse.json();
  const hardLimitUsd =
    isObject(subscriptionJson) && typeof subscriptionJson.hard_limit_usd === "number"
      ? subscriptionJson.hard_limit_usd
      : null;

  const usageResponse = await fetch(
    getBrowserRequestUrl(
      `${root}/v1/dashboard/billing/usage?start_date=${formatDateForApi(start)}&end_date=${formatDateForApi(end)}`
    ),
    {
      method: "GET",
      headers
    }
  );

  if (!usageResponse.ok) {
    const errorMessage = await readJsonError(usageResponse);
    throw new Error(errorMessage || `使用量查询失败：HTTP ${usageResponse.status}`);
  }

  const usageJson = await usageResponse.json();
  const totalUsageCents =
    isObject(usageJson) && typeof usageJson.total_usage === "number" ? usageJson.total_usage : 0;
  const usedUsd = totalUsageCents / 100;

  return {
    totalUsd: hardLimitUsd,
    remainingUsd: hardLimitUsd === null ? null : hardLimitUsd - usedUsd,
    usedUsd,
    fetchedAt: Date.now()
  };
}

async function readJsonError(response: Response) {
  try {
    const json = await response.json();

    if (typeof json === "string") {
      return json.trim();
    }

    if (!isObject(json)) {
      return "";
    }

    if (typeof json.message === "string") {
      return json.message.trim();
    }

    if (isObject(json.error) && typeof json.error.message === "string") {
      return json.error.message.trim();
    }

    return "";
  } catch {
    return "";
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function parseBackupPayload(input: unknown): BackupPayload {
  if (!isObject(input)) {
    throw new Error("备份文件不是合法对象");
  }

  const settings = input.settings;
  const generations = input.generations;
  const userPrompts = input.userPrompts;
  const apiCallLogs = input.apiCallLogs;

  if (!isObject(settings)) {
    throw new Error("备份文件缺少 settings");
  }

  if (!Array.isArray(generations) || !Array.isArray(userPrompts) || !Array.isArray(apiCallLogs)) {
    throw new Error("备份文件数据结构不完整");
  }

  const apiBaseUrl = typeof settings.apiBaseUrl === "string" ? settings.apiBaseUrl : "";
  const model = imageModelOptions.includes(settings.model as (typeof imageModelOptions)[number])
    ? (settings.model as (typeof imageModelOptions)[number])
    : imageModelOptions[0];
  const defaultGeneration = isObject(settings.defaultGeneration)
    ? {
      ...defaultGenerationSettings,
      ...settings.defaultGeneration
    }
    : defaultGenerationSettings;

  return {
    version: 1,
    exportedAt: typeof input.exportedAt === "number" ? input.exportedAt : Date.now(),
    settings: {
      apiBaseUrl,
      model,
      defaultGeneration: {
        size: typeof defaultGeneration.size === "string" ? defaultGeneration.size : defaultGenerationSettings.size,
        quality: qualityOptions.some((option) => option.value === defaultGeneration.quality)
          ? defaultGeneration.quality
          : defaultGenerationSettings.quality,
        n: countOptions.includes(defaultGeneration.n as (typeof countOptions)[number])
          ? (defaultGeneration.n as (typeof countOptions)[number])
          : defaultGenerationSettings.n,
        mode: defaultGeneration.mode === "whiteBackground" ? "whiteBackground" : "default"
      }
    },
    generations: generations as Omit<GenerationRecord, "id">[],
    userPrompts: userPrompts as Omit<PromptTemplateRecord, "id">[],
    apiCallLogs: apiCallLogs as ApiCallLogRecord[]
  };
}

function getSceneNameFromReturnPath(path: string | null) {
  if (!path) {
    return null;
  }

  const matched = path.match(/^\/app\/([^/?#]+)/);

  if (!matched?.[1]) {
    return null;
  }

  return getSceneById(matched[1])?.name ?? null;
}

export function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const apiBaseId = useId();
  const apiKeyId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveStatusTimerRef = useRef<number | null>(null);
  const saveStatusIdleTimerRef = useRef<number | null>(null);
  const autoReturnTimerRef = useRef<number | null>(null);
  const initialApiKeyWasEmptyRef = useRef(false);
  const pendingAutoReturnRef = useRef(false);

  const apiBaseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const apiKey = useSettingsStore((state) => state.apiKey);
  const model = useSettingsStore((state) => state.model);
  const defaultGeneration = useSettingsStore((state) => state.defaultGeneration);
  const setApiBaseUrl = useSettingsStore((state) => state.setApiBaseUrl);
  const setApiKey = useSettingsStore((state) => state.setApiKey);
  const setModel = useSettingsStore((state) => state.setModel);
  const setDefaultGeneration = useSettingsStore((state) => state.setDefaultGeneration);
  const resetAllSettings = useSettingsStore((state) => state.resetAllSettings);
  const hasValidConfig = useSettingsStore((state) => state.hasValidConfig());
  const returnPath =
    typeof (location.state as { from?: unknown } | null)?.from === "string"
      ? ((location.state as { from?: string }).from ?? null)
      : null;
  const onboarding = searchParams.get("onboarding") === "1";
  const returnSceneName = getSceneNameFromReturnPath(returnPath);

  const [storageSnapshot, setStorageSnapshot] = useState<StorageSnapshot>(emptyStorageSnapshot);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [dataMessage, setDataMessage] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [showPlaintextKey, setShowPlaintextKey] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "pending" | "saved">("idle");
  const [connectionResult, setConnectionResult] = useState<ConnectionTestResult>(emptyConnectionResult);
  const [balanceResult, setBalanceResult] = useState<BalanceResult | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [showAdvancedConfig, setShowAdvancedConfig] = useState(apiBaseUrl !== defaultApiBaseUrl);

  useEffect(() => {
    void readStorageSnapshot().then(setStorageSnapshot);
  }, []);

  useEffect(() => {
    initialApiKeyWasEmptyRef.current = !apiKey.trim();
  }, []);

  useEffect(() => {
    return () => {
      if (saveStatusTimerRef.current !== null) {
        window.clearTimeout(saveStatusTimerRef.current);
      }

      if (saveStatusIdleTimerRef.current !== null) {
        window.clearTimeout(saveStatusIdleTimerRef.current);
      }

       if (autoReturnTimerRef.current !== null) {
        window.clearTimeout(autoReturnTimerRef.current);
      }
    };
  }, []);

  async function refreshStorageSnapshot() {
    setStorageSnapshot(await readStorageSnapshot());
  }

  function kickSaveStatus() {
    if (saveStatusTimerRef.current !== null) {
      window.clearTimeout(saveStatusTimerRef.current);
    }

    if (saveStatusIdleTimerRef.current !== null) {
      window.clearTimeout(saveStatusIdleTimerRef.current);
    }

    setSaveStatus("pending");
    saveStatusTimerRef.current = window.setTimeout(() => {
      setSaveStatus("saved");

      if (pendingAutoReturnRef.current && returnPath && useSettingsStore.getState().hasValidConfig()) {
        pendingAutoReturnRef.current = false;
        initialApiKeyWasEmptyRef.current = false;
        const nextReturnPath: string = returnPath;
        autoReturnTimerRef.current = window.setTimeout(() => {
          navigate(nextReturnPath, { replace: true });
        }, 260);
      }

      saveStatusIdleTimerRef.current = window.setTimeout(() => {
        setSaveStatus("idle");
      }, 1500);
    }, 180);
  }

  function handleApiBaseUrlChange(value: string) {
    setApiBaseUrl(value);
    kickSaveStatus();
  }

  function handleApiKeyChange(value: string) {
    setApiKey(value);
    kickSaveStatus();
    setConnectionResult(emptyConnectionResult);

    if (returnPath && initialApiKeyWasEmptyRef.current && value.trim() && apiBaseUrl.trim() && model.trim()) {
      pendingAutoReturnRef.current = true;
    }
  }

  function handleModelChange(value: string) {
    setModel(value);
    kickSaveStatus();
    setConnectionResult(emptyConnectionResult);
  }

  async function handleTestConnection() {
    if (!apiBaseUrl.trim() || !apiKey.trim()) {
      setConnectionResult({
        status: "error",
        latencyMs: 0,
        errorMessage: "请先填写 Base URL 和 API Key。"
      });
      return;
    }

    const endpoint = resolveImagesEndpoint(apiBaseUrl);
    const startedAt = Date.now();
    setConnectionResult({
      status: "testing",
      latencyMs: 0,
      errorMessage: ""
    });

    try {
      const response = await fetch(getBrowserRequestUrl(endpoint), {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`
        }
      });
      const latencyMs = Date.now() - startedAt;

      if (response.status === 405 || response.ok) {
        setConnectionResult({
          status: "ok",
          latencyMs,
          errorMessage: ""
        });
        void handleRefreshBalance();
        return;
      }

      const errorMessage = await readJsonError(response);
      setConnectionResult({
        status: "error",
        latencyMs: 0,
        errorMessage: errorMessage || `HTTP ${response.status}`
      });
    } catch (error) {
      setConnectionResult({
        status: "error",
        latencyMs: 0,
        errorMessage: error instanceof Error ? normalizeBrowserFetchError(endpoint, error) : "连接失败"
      });
    }
  }

  async function handleRefreshBalance() {
    if (!apiBaseUrl.trim() || !apiKey.trim()) {
      setBalanceError("请先填写 Base URL 和 API Key。");
      setBalanceResult(null);
      return;
    }

    setBalanceLoading(true);
    setBalanceError(null);

    try {
      const nextBalance = await fetchBalance(apiBaseUrl, apiKey);
      setBalanceResult(nextBalance);
    } catch (error) {
      setBalanceResult(null);
      setBalanceError(error instanceof Error ? error.message : "查询失败");
    } finally {
      setBalanceLoading(false);
    }
  }

  async function runDataAction(actionKey: string, action: () => Promise<void>, successMessage: string) {
    setBusyAction(actionKey);
    setDataMessage(null);
    setDataError(null);

    try {
      await action();
      setDataMessage(successMessage);
    } catch (error) {
      setDataError(error instanceof Error ? error.message : "操作失败");
    } finally {
      setBusyAction(null);
      await refreshStorageSnapshot();
    }
  }

  async function handleExport() {
    await runDataAction(
      "export",
      async () => {
        const [generations, userPrompts, apiCallLogs] = await Promise.all([
          db.generations.toArray(),
          db.userPrompts.toArray(),
          db.apiCallLogs.toArray()
        ]);

        downloadJson(`ai-image-studio-backup-${new Date().toISOString().slice(0, 10)}.json`, {
          version: 1,
          exportedAt: Date.now(),
          settings: {
            apiBaseUrl,
            model,
            defaultGeneration
          },
          generations: generations.map(({ id, ...record }) => record),
          userPrompts: userPrompts.map(({ id, ...record }) => record),
          apiCallLogs
        });
      },
      "本地数据已导出。"
    );
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    await runDataAction(
      "import",
      async () => {
        const payload = parseBackupPayload(JSON.parse(await file.text()));

        await db.transaction("rw", db.generations, db.userPrompts, db.apiCallLogs, async () => {
          if (payload.generations.length > 0) {
            await db.generations.bulkAdd(payload.generations);
          }

          if (payload.userPrompts.length > 0) {
            await db.userPrompts.bulkAdd(payload.userPrompts);
          }

          if (payload.apiCallLogs.length > 0) {
            await db.apiCallLogs.bulkPut(payload.apiCallLogs);
          }
        });

        setApiBaseUrl(payload.settings.apiBaseUrl);
        setModel(payload.settings.model);
        setDefaultGeneration(payload.settings.defaultGeneration);
        setShowAdvancedConfig(payload.settings.apiBaseUrl !== defaultApiBaseUrl);
      },
      "备份已导入。"
    );
  }

  async function handleClearAllData() {
    if (
      typeof window !== "undefined"
      && window.prompt("输入「确认清空」以确认。") !== "确认清空"
    ) {
      return;
    }

    await runDataAction(
      "clear",
      async () => {
        resetAllSettings();

        await db.transaction("rw", db.generations, db.userPrompts, db.apiCallLogs, async () => {
          await Promise.all([
            db.generations.clear(),
            db.userPrompts.clear(),
            db.apiCallLogs.clear()
          ]);
        });
      },
      "所有本地配置和历史数据已清空。"
    );
  }

  const storageDescription = storageSnapshot.level === "unknown"
    ? "存储用量未知。"
    : `本地存储已用 ${formatStorageSize(storageSnapshot.usageBytes)} / ${formatStorageSize(storageSnapshot.quotaBytes)}`;
  const storageBarClass = {
    ok: "bg-accent",
    warning: "bg-warning",
    critical: "bg-ink-red",
    unknown: "bg-ink-muted"
  }[storageSnapshot.level];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-8">
      {(onboarding || (returnPath && returnPath !== "/" && returnPath !== "/settings")) ? (
        <div
          role="status"
          className="relative overflow-hidden rounded-card border border-accent/30 bg-ink-surface studio-spot p-4 text-sm text-ink-text"
        >
          <div
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-4">
            <p>
              {returnSceneName
                ? `先填一次 API 才能用「${returnSceneName}」。填完后可以直接回去继续。`
                : onboarding
                  ? "欢迎来到工作台。先完成一次 API 配置，之后就可以直接开始生图。"
                  : "先完成一次 API 配置，完成后就能回到刚才的页面继续。"}
            </p>
            {returnPath && hasValidConfig ? (
              <button
                type="button"
                onClick={() => navigate(returnPath, { replace: true })}
                className="inline-flex shrink-0 items-center gap-1 rounded-ctrl border border-accent/45 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/15"
              >
                返回继续
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            aria-label="返回首页"
            className="inline-flex h-8 w-8 items-center justify-center rounded-ctrl border border-ink-border text-ink-sub transition-all duration-200 ease-layout hover:border-ink-muted hover:bg-ink-elevated hover:text-ink-text"
          >
            <ArrowLeft size={14} />
          </Link>
          <p className="text-2xs uppercase tracking-[0.22em] text-accent">Settings</p>
        </div>
        <h1 className="font-display text-3xl font-semibold leading-tight track-tight-2 text-ink-text">
          设置
        </h1>
        <p className="text-sm text-ink-sub">
          数据只保存在你当前浏览器，不会自动上传到任何服务器。
        </p>
      </header>

      <SettingsSection
        title="接口配置"
        description="OpenAI 兼容接口地址、API Key 和默认模型。模型只保留 gpt-image-2 与 gpt-image-1.5。"
        icon={<Lock size={20} aria-hidden="true" />}
      >
        <div className="rounded-card border border-ink-border bg-ink-bg/40 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-sub">
              API 端点当前为{" "}
              <code className="rounded-1 border border-ink-border/60 bg-ink-elevated px-1 py-0.5 font-mono text-xs">
                {apiBaseUrl}
              </code>
            </p>
            <button
              type="button"
              onClick={() => setShowAdvancedConfig((current) => !current)}
              className="text-xs text-ink-sub transition-colors hover:text-ink-text"
            >
              {showAdvancedConfig ? "隐藏高级设置" : "高级设置"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={() => void handleTestConnection()}
            disabled={connectionResult.status === "testing"}
            className="focus-glow inline-flex h-9 items-center gap-2 rounded-ctrl border border-ink-border bg-ink-bg px-4 text-sm font-medium text-ink-text transition-colors hover:border-ink-muted disabled:opacity-50"
          >
            {connectionResult.status === "testing" ? (
              <>
                <LoaderCircle size={14} className="animate-spin" />
                <span>测试中…</span>
              </>
            ) : (
              <>
                <Zap size={14} />
                <span>测试连接</span>
              </>
            )}
          </button>

          {connectionResult.status === "ok" ? (
            <div className="flex items-center gap-1.5 text-sm text-ok">
              <span>连接正常</span>
              <span className="text-ink-sub">· {connectionResult.latencyMs} ms</span>
            </div>
          ) : null}

          {connectionResult.status === "error" ? (
            <div className="flex items-center gap-1.5 text-sm text-err">
              <span>{connectionResult.errorMessage}</span>
            </div>
          ) : null}

          {balanceLoading ? (
            <div className="inline-flex items-center gap-1.5 text-sm text-ink-sub">
              <LoaderCircle size={14} className="animate-spin" />
              <span>查询余额中…</span>
            </div>
          ) : null}

          {!balanceLoading && balanceError ? (
            <div className="inline-flex items-center gap-2 text-sm text-err">
              <span>{balanceError}</span>
              <button
                type="button"
                onClick={() => void handleRefreshBalance()}
                disabled={!hasValidConfig}
                className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-ink-border px-2 text-xs text-ink-sub transition-colors hover:border-ink-muted hover:text-ink-text disabled:opacity-50"
              >
                <span>重试</span>
              </button>
            </div>
          ) : null}

          {!balanceLoading && !balanceError && balanceResult ? (
            <div className="inline-flex flex-col">
              <div className="inline-flex items-center gap-1.5 text-sm text-ok">
                <span className="font-medium">
                  {balanceResult.remainingUsd === null || balanceResult.totalUsd === null
                    ? "余额无上限"
                    : `余额 $${balanceResult.remainingUsd.toFixed(2)} / 总 $${balanceResult.totalUsd.toFixed(2)}`}
                </span>
                <span className="text-ink-sub">
                  · {new Date(balanceResult.fetchedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRefreshBalance()}
                  disabled={!hasValidConfig}
                  className="inline-flex h-7 items-center gap-1 rounded-ctrl border border-ink-border px-2 text-xs text-ink-sub transition-colors hover:border-ink-muted hover:text-ink-text disabled:opacity-50"
                >
                  <span>刷新</span>
                </button>
              </div>
              <span className="pl-[2px] text-xs text-ink-sub">本月已用 ${balanceResult.usedUsd.toFixed(2)}</span>
            </div>
          ) : null}

          {!balanceLoading && !balanceError && !balanceResult ? (
            <button
              type="button"
              onClick={() => void handleRefreshBalance()}
              disabled={!hasValidConfig}
              className="focus-glow inline-flex h-9 items-center gap-2 rounded-ctrl border border-ink-border bg-ink-bg px-3 text-sm text-ink-sub transition-colors hover:border-ink-muted hover:text-ink-text disabled:opacity-50"
            >
              <span>查看余额</span>
            </button>
          ) : null}
        </div>

        <Field
          label="API Key"
          helper="仅保存在浏览器本地，不会上传到我们的服务器。"
        >
          <div className="relative">
            <input
              id={apiKeyId}
              type={showPlaintextKey ? "text" : "password"}
              spellCheck={false}
              autoComplete="off"
              value={apiKey}
              placeholder="sk-..."
              onChange={(event) => handleApiKeyChange(event.target.value)}
              className="focus-glow h-10 w-full rounded-ctrl border border-ink-border bg-ink-bg pl-3 pr-10 font-mono text-sm text-ink-text placeholder:text-ink-muted"
            />
            <button
              type="button"
              onClick={() => setShowPlaintextKey((current) => !current)}
              aria-label={showPlaintextKey ? "隐藏 API Key" : "显示 API Key"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-ctrl p-1.5 text-ink-sub transition-colors hover:bg-ink-surface hover:text-ink-text"
            >
              {showPlaintextKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        <div className="rounded-card border border-ink-border bg-ink-bg/40 p-4 space-y-3">
          <h4 className="flex items-center gap-2 text-sm font-medium text-ink-text">
            <Info size={14} aria-hidden="true" />
            使用说明
          </h4>
          <ul className="space-y-2 text-xs text-ink-sub">
            <li>1. 填写可用的 API Key。</li>
            <li>2. 模型只保留 `gpt-image-2` 和 `gpt-image-1.5`。</li>
          </ul>
        </div>

        {showAdvancedConfig ? (
          <div className="rounded-card border border-ink-border bg-ink-bg/40 p-4">
            <Field
              label="API Base URL"
              helper="默认值可直接使用；如果你有自己的兼容接口，也可以在这里改。"
            >
              <input
                id={apiBaseId}
                type="text"
                spellCheck={false}
                autoComplete="off"
                value={apiBaseUrl}
                onChange={(event) => handleApiBaseUrlChange(event.target.value)}
                className="focus-glow h-10 w-full rounded-ctrl border border-ink-border bg-ink-bg px-3 font-mono text-sm text-ink-text placeholder:text-ink-muted"
              />
            </Field>
          </div>
        ) : null}

        <Field
          label="模型"
          helper="默认使用 gpt-image-2，需要更轻量时切换到 gpt-image-1.5。"
        >
          <div className="grid grid-cols-2 gap-2">
            {imageModelOptions.map((option) => {
              const active = model === option;

              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleModelChange(option)}
                  aria-pressed={active}
                  className={cn(
                    "h-10 rounded-ctrl border text-sm font-mono transition-colors",
                    active
                      ? "border-accent bg-accent text-ink-bg"
                      : "border-ink-border bg-ink-bg text-ink-text hover:border-ink-muted"
                  )}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </Field>

        <div className="flex items-center justify-between pt-2">
          <span className="inline-flex min-h-[1em] items-center gap-1.5 text-xs">
            {saveStatus === "saved" ? <span className="text-ok">已保存</span> : null}
            {saveStatus === "pending" ? (
              <>
                <LoaderCircle size={12} className="animate-spin text-ink-sub" />
                <span className="text-ink-sub">保存中…</span>
              </>
            ) : null}
            {saveStatus === "idle" ? (
              <span className={cn(hasValidConfig ? "text-ink-muted" : "text-ink-muted")}>编辑后自动保存</span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={resetAllSettings}
            className="h-9 rounded-ctrl px-4 text-sm text-ink-sub transition-colors hover:bg-ink-surface hover:text-ink-text"
          >
            恢复默认
          </button>
        </div>
      </SettingsSection>

      <div className="px-1">
        <Link
          to="/settings/logs"
          className="text-sm text-accent transition-colors hover:text-accent-hi hover:underline underline-offset-2"
        >
          查看完整调用日志 →
        </Link>
      </div>

      <SettingsSection
        title="默认生成参数"
        description="新打开的场景会套用这里的默认值，单个场景内你仍然可以单独修改。"
        icon={<SlidersVertical size={20} aria-hidden="true" />}
      >
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-ink-text">默认尺寸</span>
            <span className="font-mono text-xs text-ink-muted">{defaultGeneration.size}</span>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {sizeOptions.map((option) => {
              const active = option.value === defaultGeneration.size;

              return (
                <button
                  key={option.value}
                  type="button"
                  title={option.value}
                  aria-pressed={active}
                  onClick={() => setDefaultGeneration({ size: option.value })}
                  className={cn(
                    "flex h-[72px] flex-col items-center justify-end gap-1.5 rounded-ctrl border transition-colors",
                    active
                      ? "border-accent bg-accent text-ink-bg"
                      : "border-ink-border bg-ink-bg text-ink-sub hover:border-ink-muted hover:text-ink-text"
                  )}
                >
                  <span
                    className={cn(
                      "rounded-sm border",
                      active
                        ? "border-ink-bg/40 bg-ink-bg/25"
                        : "border-ink-muted bg-ink-elevated"
                    )}
                    style={{ width: option.width, height: option.height }}
                  />
                  <span className="text-2xs font-medium leading-none">{option.label}</span>
                  {option.slow ? (
                    <span className={cn("text-2xs leading-none", active ? "text-ink-bg/70" : "text-ink-muted")}>
                      较慢
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-ink-text">默认张数</span>
            <span className="text-xs text-ink-muted">每次出 {defaultGeneration.n} 张</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {countOptions.map((option) => {
              const active = option === defaultGeneration.n;

              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDefaultGeneration({ n: option })}
                  className={cn(
                    "h-10 rounded-ctrl border text-sm font-medium transition-colors",
                    active
                      ? "border-accent bg-accent text-ink-bg"
                      : "border-ink-border bg-ink-bg text-ink-sub hover:border-ink-muted hover:text-ink-text"
                  )}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-ink-text">默认质量</span>
            <span className="text-xs text-ink-muted">决定成图分辨率和细节</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {qualityOptions.map((option) => {
              const active = option.value === defaultGeneration.quality;

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDefaultGeneration({ quality: option.value })}
                  className={cn(
                    "h-9 rounded-2 border px-4 text-sm font-medium transition-colors",
                    active
                      ? "border-accent bg-accent text-ink-bg"
                      : "border-ink-border bg-ink-bg text-ink-sub hover:border-ink-muted hover:text-ink-text"
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        title="数据管理"
        description="导出、导入、清空本地数据。这里不会修改远端接口上的任何数据。"
        icon={<Database size={20} aria-hidden="true" />}
      >
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-text">{storageDescription}</span>
            <span className="font-mono text-xs text-ink-muted">{storageSnapshot.percentUsed.toFixed(1)}%</span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-1 bg-ink-bg">
            <div
              className={cn("h-full transition-all duration-500", storageBarClass)}
              style={{ width: `${Math.min(100, Math.max(0, storageSnapshot.percentUsed))}%` }}
            />
          </div>
        </div>

        <div className="border-t border-ink-border">
          <ActionRow
            title="导出全部数据"
            description="打包成 JSON。包含历史记录、提示词模板、调用日志和默认参数，不包含 API Key。"
            action={
              <button
                type="button"
                onClick={() => void handleExport()}
                disabled={busyAction !== null}
                className="inline-flex h-9 items-center gap-1.5 rounded-ctrl border border-ink-border bg-ink-bg px-4 text-sm text-ink-text transition-colors hover:border-ink-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={16} />
                {busyAction === "export" ? "导出中…" : "导出"}
              </button>
            }
          />

          <ActionRow
            title="从备份恢复"
            description="导入之前导出的 JSON，恢复历史、提示词库、调用日志和默认参数。"
            action={
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(event) => void handleImport(event)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busyAction !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-ctrl border border-ink-border bg-ink-bg px-4 text-sm text-ink-text transition-colors hover:border-ink-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Upload size={16} />
                  {busyAction === "import" ? "导入中…" : "选择文件"}
                </button>
              </>
            }
          />

          <ActionRow
            title="清空所有本地数据"
            description="API 配置、默认参数、历史记录和日志都会被清掉，不可恢复。"
            action={
              <button
                type="button"
                onClick={() => void handleClearAllData()}
                disabled={busyAction !== null}
                className="inline-flex h-9 items-center gap-1.5 rounded-ctrl border border-ink-red/40 bg-transparent px-4 text-sm text-ink-red transition-colors hover:border-ink-red hover:bg-ink-red/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size={16} />
                {busyAction === "clear" ? "清空中…" : "清空"}
              </button>
            }
          />
        </div>

        {dataMessage ? <p className="text-sm text-ok">{dataMessage}</p> : null}
        {dataError ? <p className="text-sm text-err">{dataError}</p> : null}
      </SettingsSection>

      <SettingsSection
        title="关于"
        icon={<Info size={20} aria-hidden="true" />}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-[88px_1fr] items-baseline gap-4">
            <span className="text-xs text-ink-sub">项目</span>
            <span className="text-xs text-ink-text">AI生图</span>
          </div>
          <div className="grid grid-cols-[88px_1fr] items-baseline gap-4">
            <span className="text-xs text-ink-sub">模式</span>
            <span className="text-xs text-ink-text">纯前端 / 无登录 / 无后端账户</span>
          </div>
          <div className="grid grid-cols-[88px_1fr] items-baseline gap-4">
            <span className="text-xs text-ink-sub">数据存储</span>
            <span className="text-xs text-ink-text">localStorage / IndexedDB（仅本机）</span>
          </div>
        </div>

        <p className="border-t border-ink-border pt-1 text-2xs italic text-ink-muted">
          数据只会留在你当前浏览器里，不会自动上传到任何服务器。
        </p>
      </SettingsSection>
    </div>
  );
}

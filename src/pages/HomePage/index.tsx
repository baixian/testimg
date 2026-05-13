import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  ArrowUpDown,
  Filter,
  Images,
  LockKeyhole,
  Sparkles,
  TrendingUp,
  Zap
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BatchPreviewModal } from "@/components/shared/BatchPreviewModal";
import { db } from "@/db";
import type { GenerationRecord } from "@/db/schema";
import { getSceneById, scenes, type SceneDefinition } from "@/features/scenes/scene-config";
import { useLiveQueryState } from "@/lib/data/useLiveQueryState";
import { stashGeneratorDraft } from "@/lib/generator-session";
import { buildHistoryBatches, type HistoryBatch } from "@/lib/history-batches";
import { cn } from "@/lib/utils/cn";
import { useSettingsStore } from "@/stores/settings.store";

function SceneCard({
  scene,
  locked
}: {
  scene: SceneDefinition;
  locked: boolean;
}) {
  const Icon = scene.icon;

  return (
    <Link
      to={`/app/${scene.id}`}
      aria-label={`进入 ${scene.name} 场景${locked ? "（需先配置 API）" : ""}`}
      className="group relative block aspect-[16/10] overflow-hidden rounded-[28px] border border-ink-border bg-ink-surface shadow-card transition-all duration-500 ease-layout hover:-translate-y-1 hover:border-accent/50 hover:shadow-glow"
    >
      {scene.heroImageUrl ? (
        <img
          src={scene.heroImageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-layout group-hover:scale-[1.03]"
        />
      ) : (
        <div
          className="absolute inset-0 transition-transform duration-500 ease-layout group-hover:scale-[1.03]"
          style={{ background: scene.heroArtwork }}
          aria-hidden="true"
        />
      )}
      <div className="absolute inset-0 bg-grid-fine bg-grid opacity-30" />

      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/45 to-transparent opacity-70" />

      <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
        {scene.badge ? (
          <span className="rounded-full border border-accent/35 bg-accent/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-accent">
            {scene.badge}
          </span>
        ) : null}
        {locked ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/55 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em] text-ivory/85 backdrop-blur-sm">
            <LockKeyhole size={10} />
            未授权
          </span>
        ) : null}
      </div>

      <div className="absolute left-4 top-4 z-10 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-black/20 text-accent backdrop-blur-md">
        <Icon size={18} />
      </div>

      <div className="absolute inset-x-0 bottom-0 z-10 space-y-1 p-4">
        <h2 className="font-display text-[21px] font-semibold leading-tight tracking-[-0.04em] text-ivory">
          {scene.name}
        </h2>
        <p className="line-clamp-1 text-[12.5px] text-ivory/72">{scene.description}</p>
        <p className="flex items-center gap-1 pt-1 text-[11px] font-medium uppercase tracking-[0.18em] text-accent opacity-0 transition-all duration-300 ease-layout group-hover:translate-y-0 group-hover:opacity-100">
          {locked ? "配置后启用" : "进入工作台"}
          <ArrowUpRight size={12} />
        </p>
      </div>
    </Link>
  );
}

function ShowcaseCard({ scene }: { scene: SceneDefinition }) {
  return (
    <article className="space-y-3 rounded-[26px] border border-ink-border bg-ink-surface/80 p-4 shadow-card">
      <header className="flex items-center justify-between">
        <h3 className="font-display text-[18px] font-semibold tracking-[-0.04em] text-ink-text">
          {scene.name}
        </h3>
        <Link
          to={`/app/${scene.id}`}
          className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent transition hover:text-accent-hi"
        >
          立即试用 →
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <div className="overflow-hidden rounded-[22px] border border-ink-border bg-ink-bg/70">
          <div className="aspect-square bg-[linear-gradient(135deg,rgba(255,255,255,0.02),rgba(255,255,255,0.01))] p-4">
            <div className="flex h-full items-end rounded-[18px] border border-dashed border-white/10 bg-black/10 p-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-ink-muted">原图</p>
                <p className="mt-2 text-xs leading-6 text-ink-sub">{scene.promptHint}</p>
              </div>
            </div>
          </div>
        </div>
        <div className="overflow-hidden rounded-[22px] border border-ink-border bg-black/20">
          <div className="relative aspect-square">
            {scene.heroImageUrl ? (
              <img
                src={scene.heroImageUrl}
                alt={`${scene.name} 效果示例`}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0" style={{ background: scene.heroArtwork }} />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent p-3" />
            <div className="absolute inset-x-0 bottom-0 p-3">
              <div className="rounded-[18px] border border-white/5 bg-black/25 p-3 backdrop-blur-sm">
                <p className="text-[10px] uppercase tracking-[0.22em] text-accent/85">AI 效果</p>
                <p className="mt-2 text-xs leading-6 text-ivory/70">{scene.outputFocus}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function RecentTile({
  record,
  onOpen
}: {
  record: GenerationRecord;
  onOpen: (record: GenerationRecord) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(record)}
      title={`${record.sceneId} · ${new Date(record.createdAt).toLocaleString("zh-CN")}`}
      className="group relative h-[120px] w-[120px] shrink-0 snap-start overflow-hidden rounded-2xl border border-ink-border bg-ink-elevated text-left transition hover:border-accent/45"
    >
      {record.imageUrl ? (
        <img
          src={record.imageUrl}
          alt={record.promptSummary}
          className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(201,169,110,0.2),transparent_40%),linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.01))]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink-bg/90 via-ink-bg/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-bg/90 to-transparent px-2 py-2 opacity-0 transition group-hover:opacity-100">
        <p className="truncate text-[11px] text-ink-sub">{record.sceneId}</p>
      </div>
    </button>
  );
}

function WorkWallCard({
  batch,
  scene,
  layoutClassName,
  onPreview
}: {
  batch: HistoryBatch;
  scene: SceneDefinition | null;
  layoutClassName: string;
  onPreview: (batch: HistoryBatch) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPreview(batch)}
      className={cn(
        "group relative h-full min-h-[220px] overflow-hidden rounded-[30px] border border-ink-border bg-ink-surface text-left shadow-card transition-all duration-500 ease-layout hover:-translate-y-1 hover:border-accent/40 hover:shadow-glow",
        layoutClassName,
      )}
    >
      {batch.lead.imageUrl ? (
        <img
          src={batch.lead.imageUrl}
          alt={batch.lead.promptSummary}
          className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-layout group-hover:scale-[1.04]"
        />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/20 to-black/85" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(201,169,110,0.22),transparent_32%)]" />

      <div className="absolute left-4 top-4 flex flex-wrap gap-2">
        <span className="rounded-full border border-accent/25 bg-black/50 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-accent backdrop-blur">
          {scene?.name ?? batch.lead.sceneId}
        </span>
        <span className="rounded-full border border-white/10 bg-black/45 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-ivory/80 backdrop-blur">
          {batch.records.length} 张
        </span>
      </div>

      <div className="absolute right-4 top-4 rounded-full border border-white/10 bg-black/45 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-ivory/80 backdrop-blur">
        {new Date(batch.createdAt).toLocaleDateString("zh-CN")}
      </div>

      {batch.records.length > 1 ? (
        <div className="absolute right-4 bottom-20 flex -space-x-3">
          {batch.records.slice(0, 3).map((record, index) => (
            <div
              key={`${record.createdAt}-${index}`}
              className="h-12 w-12 overflow-hidden rounded-2xl border border-white/10 bg-black/30 shadow-card backdrop-blur"
            >
              {record.imageUrl ? (
                <img
                  src={record.imageUrl}
                  alt={record.promptSummary}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-x-5 top-[88px] translate-y-3 rounded-[24px] border border-white/8 bg-black/38 p-4 opacity-0 backdrop-blur-md transition-all duration-300 ease-layout group-hover:translate-y-0 group-hover:opacity-100">
        <p className="text-[10px] uppercase tracking-[0.2em] text-accent/85">Batch Brief</p>
        <p className="mt-3 text-sm leading-7 text-ivory/82">
          {scene?.outputFocus ?? "回到对应场景继续查看该批次的完整结果。"}
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.16em] text-ivory/72">
          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1">
            {new Date(batch.createdAt).toLocaleTimeString("zh-CN", {
              hour: "2-digit",
              minute: "2-digit"
            })}
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1">
            Prompt {batch.lead.promptSummary.length}
          </span>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 p-5">
        <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
          Works Wall
        </p>
        <h3 className="mt-3 font-display text-[24px] leading-none tracking-[-0.05em] text-ivory">
          {scene?.tagline ?? "回到对应场景继续编辑"}
        </h3>
        <p className="mt-3 line-clamp-2 max-w-[92%] text-sm leading-7 text-ivory/72">
          {batch.lead.promptSummary}
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.16em] text-ivory/75">
          <span className="rounded-full border border-white/10 bg-black/35 px-2 py-1">
            {batch.lead.params.size}
          </span>
          <span className="rounded-full border border-white/10 bg-black/35 px-2 py-1">
            {batch.lead.params.quality}
          </span>
          <span className="rounded-full border border-white/10 bg-black/35 px-2 py-1">
            {batch.lead.model}
          </span>
        </div>
        <p className="mt-4 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-accent opacity-0 transition-all duration-300 ease-layout group-hover:opacity-100">
          预览该批次
          <ArrowUpRight size={12} />
        </p>
      </div>
    </button>
  );
}

export function HomePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const hasValidConfig = useSettingsStore((state) => state.hasValidConfig());
  const model = useSettingsStore((state) => state.model);
  const apiBaseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const [previewBatch, setPreviewBatch] = useState<HistoryBatch | null>(null);
  const [workWallSceneFilter, setWorkWallSceneFilter] = useState<string>("all");
  const [workWallSort, setWorkWallSort] = useState<"latest" | "volume" | "scene">("latest");

  const startOfToday = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }, []);

  const records = useLiveQueryState<GenerationRecord[]>(
    () => db.generations.orderBy("createdAt").reverse().limit(24).toArray(),
    [],
    [],
  );

  const totalHistoryCount = useLiveQueryState<number>(() => db.generations.count(), [], 0);
  const todayCount = useLiveQueryState<number>(
    () => db.generations.where("createdAt").aboveOrEqual(startOfToday).count(),
    [startOfToday],
    0,
  );

  const showcaseScenes = useMemo(
    () =>
      ["freeform", "product-main", "model-tryon", "scene-compose"]
        .map((sceneId) => scenes.find((scene) => scene.id === sceneId))
        .filter((scene): scene is SceneDefinition => Boolean(scene)),
    [],
  );

  const historyBatches = useMemo(() => buildHistoryBatches(records), [records]);
  const workWallSceneOptions = useMemo(
    () =>
      historyBatches
        .map((batch) => getSceneById(batch.lead.sceneId))
        .filter((scene, index, array): scene is SceneDefinition => {
          if (!scene) {
            return false;
          }

          return array.findIndex((item) => item?.id === scene.id) === index;
        }),
    [historyBatches],
  );
  const filteredBatches = useMemo(
    () =>
      historyBatches.filter(
        (batch) => workWallSceneFilter === "all" || batch.lead.sceneId === workWallSceneFilter,
      ),
    [historyBatches, workWallSceneFilter],
  );
  const sortedBatches = useMemo(() => {
    const next = [...filteredBatches];

    next.sort((left, right) => {
      if (workWallSort === "volume") {
        return (
          right.records.length - left.records.length ||
          right.createdAt - left.createdAt
        );
      }

      if (workWallSort === "scene") {
        const leftScene = getSceneById(left.lead.sceneId)?.name ?? left.lead.sceneId;
        const rightScene = getSceneById(right.lead.sceneId)?.name ?? right.lead.sceneId;

        return (
          leftScene.localeCompare(rightScene, "zh-CN") ||
          right.createdAt - left.createdAt
        );
      }

      return right.createdAt - left.createdAt;
    });

    return next;
  }, [filteredBatches, workWallSort]);
  const featuredBatches = sortedBatches.slice(0, 6);
  const highlightedBatch = featuredBatches[0] ?? null;
  const highlightedScene = highlightedBatch ? getSceneById(highlightedBatch.lead.sceneId) : null;

  function handleOpenBatch(
    batch: HistoryBatch,
    activeResultIndex = 0,
    activeRecordId?: number,
  ) {
    stashGeneratorDraft({
      sceneId: batch.lead.sceneId,
      prompt: batch.lead.prompt,
      params: batch.lead.params,
      historyBatchCreatedAt: batch.createdAt,
      historyResultIndex: activeResultIndex,
      historyRecordId: activeRecordId
    });
    navigate(`/app/${batch.lead.sceneId}`);
  }

  function handleOpenRecord(record: GenerationRecord) {
    stashGeneratorDraft({
      sceneId: record.sceneId,
      prompt: record.prompt,
      params: record.params,
      historyBatchCreatedAt: record.createdAt,
      historyRecordId: typeof record.id === "number" ? record.id : undefined
    });
    navigate(`/app/${record.sceneId}`);
  }

  function handlePreviewBatch(batch: HistoryBatch) {
    setPreviewBatch(batch);
  }

  return (
    <div className="px-8 py-8 md:px-10">
      <div className="mx-auto max-w-[1280px] space-y-8">
        {!hasValidConfig ? (
          <div className="relative flex items-center gap-4 overflow-hidden rounded-[28px] border border-accent/30 bg-ink-surface p-4 shadow-card">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-accent/40 bg-accent/8 text-accent">
              <Sparkles size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium text-ink-text">
                配置一次 API，解锁全部 {scenes.length} 个生图场景
              </p>
              <p className="mt-0.5 text-[11.5px] text-ink-sub">
                浏览下方场景了解能做什么，准备好就去配置，大约 30 秒。
              </p>
            </div>
            <Link
              to="/settings?onboarding=1"
              state={{ from: `${location.pathname}${location.search}${location.hash}` }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-ctrl border border-accent/55 bg-accent/8 px-3.5 py-1.5 text-[12px] font-medium uppercase tracking-wider text-accent transition hover:bg-accent/15 hover:border-accent"
            >
              立即配置
              <ArrowUpRight size={13} />
            </Link>
          </div>
        ) : null}

        <header className="space-y-4 pt-2">
          <p className="text-[11px] uppercase tracking-[0.32em] text-accent">
            E-Commerce Studio · 电商摄影棚
          </p>
          <h1 className="font-display text-[40px] font-semibold leading-[1.05] tracking-[-0.05em] text-ink-text lg:text-[52px]">
            选一个场景，
            <br className="hidden md:block" />
            开始<em className="not-italic text-accent">创作</em>。
          </h1>
          <p className="max-w-[560px] text-[15px] leading-relaxed text-ink-sub">
            为电商场景定制的 AI 生图工具，免去复杂的 prompt 工程。当前仿站已复刻工作台骨架、场景结构和本地数据层，下一阶段继续向像素级界面收敛。
          </p>
        </header>

        <div className="flex flex-wrap gap-3" role="status" aria-label="状态概览">
          <div className="inline-flex h-8 items-center gap-2 rounded-full border border-ink-border bg-ink-surface px-3 text-[13px] text-ink-text">
            <TrendingUp size={14} />
            <span>今日生成 · {todayCount} 张</span>
          </div>
          <div className="inline-flex h-8 items-center gap-2 rounded-full border border-ink-border bg-ink-surface px-3 text-[13px] text-ink-text">
            <Images size={14} />
            <span>历史作品 · {totalHistoryCount} 张</span>
          </div>
          <div
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px]",
              hasValidConfig
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-warn/30 bg-warn/10 text-warn",
            )}
          >
            <Zap size={14} />
            <span>API · {hasValidConfig ? "已连接" : "未配置"}</span>
          </div>
          <div className="inline-flex h-8 items-center gap-2 rounded-full border border-ink-border bg-ink-surface px-3 text-[13px] text-ink-sub">
            <span className="font-mono text-[12px] text-ink-text">{model}</span>
            <span>·</span>
            <span className="max-w-[180px] truncate">{apiBaseUrl}</span>
          </div>
        </div>

        <section aria-label="场景列表">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {scenes.map((scene) => (
              <SceneCard key={scene.id} scene={scene} locked={!hasValidConfig} />
            ))}
          </div>
        </section>

        <section aria-label="效果展示" className="space-y-6 pt-4">
          <div className="space-y-2 border-t border-ink-border pt-8">
            <p className="text-[11px] uppercase tracking-[0.28em] text-accent">Showcase</p>
            <h2 className="font-display text-[28px] font-semibold tracking-[-0.05em] text-ink-text">
              效果展示
            </h2>
            <p className="text-sm text-ink-sub">
              目标站用真实拖动对比展示原图与生成效果。当前仿站先还原信息层级和视觉密度，再继续补真实素材和交互。
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {showcaseScenes.map((scene) => (
              <ShowcaseCard key={scene.id} scene={scene} />
            ))}
          </div>
        </section>

        <section className="border-t border-ink-border pt-8" aria-label="作品墙">
          <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-accent">Works Wall</p>
              <h2 className="mt-3 font-display text-[28px] font-semibold tracking-[-0.05em] text-ink-text">
                最近批次
              </h2>
              <p className="mt-2 max-w-[640px] text-sm leading-7 text-ink-sub">
                这里直接按真实历史批次展示作品。点卡片先预览完整批次，再决定是否回到对应场景工作台继续编辑。
              </p>
            </div>
            {featuredBatches.length > 0 ? (
              <Link
                to="/history"
                className="text-sm font-medium text-accent transition hover:opacity-80"
              >
                查看全部历史 →
              </Link>
            ) : null}
          </div>

          {workWallSceneOptions.length > 0 ? (
            <div className="mb-6 space-y-3">
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-ink-border bg-ink-surface px-3 py-2 text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                  <Filter size={12} />
                  Scene Filter
                </span>
                {[
                  {
                    id: "all",
                    name: "全部",
                    count: historyBatches.length
                  },
                  ...workWallSceneOptions.map((scene) => ({
                    id: scene.id,
                    name: scene.name,
                    count: historyBatches.filter((batch) => batch.lead.sceneId === scene.id).length
                  }))
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setWorkWallSceneFilter(option.id)}
                    className={cn(
                      "rounded-full border px-4 py-2 text-xs transition",
                      workWallSceneFilter === option.id
                        ? "border-accent/35 bg-accent/10 text-accent"
                        : "border-ink-border bg-ink-surface text-ink-sub hover:text-ink-text",
                    )}
                  >
                    {option.name} · {option.count}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-ink-border bg-ink-surface px-3 py-2 text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                  <ArrowUpDown size={12} />
                  Sort
                </span>
                {[
                  { value: "latest", label: "最新优先" },
                  { value: "volume", label: "批次数量" },
                  { value: "scene", label: "场景排序" }
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setWorkWallSort(option.value as typeof workWallSort)}
                    className={cn(
                      "rounded-full border px-4 py-2 text-xs transition",
                      workWallSort === option.value
                        ? "border-accent/35 bg-accent/10 text-accent"
                        : "border-ink-border bg-ink-bg/60 text-ink-sub hover:text-ink-text",
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {featuredBatches.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-[30px] border border-dashed border-ink-border bg-ink-surface/50">
              <div className="flex flex-col items-center gap-2 text-ink-sub">
                <Images size={28} />
                <p className="text-sm">
                  {historyBatches.length === 0
                    ? "还没有可展示的作品批次，先去任意场景生成一组图片。"
                    : "当前筛选条件下还没有批次，换一个场景筛选试试。"}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <article className="overflow-hidden rounded-[32px] border border-ink-border bg-ink-surface shadow-card">
                <div className="relative min-h-[420px]">
                  {highlightedBatch?.lead.imageUrl ? (
                    <img
                      src={highlightedBatch.lead.imageUrl}
                      alt={highlightedBatch.lead.promptSummary}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/30 to-black/90" />
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(201,169,110,0.22),transparent_34%)]" />

                  <div className="absolute left-5 top-5 flex flex-wrap gap-2">
                    <span className="rounded-full border border-accent/25 bg-black/45 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-accent backdrop-blur">
                      {highlightedScene?.name ?? highlightedBatch?.lead.sceneId}
                    </span>
                    <span className="rounded-full border border-white/10 bg-black/45 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-ivory/80 backdrop-blur">
                      Hero Batch
                    </span>
                    <span className="rounded-full border border-white/10 bg-black/45 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-ivory/80 backdrop-blur">
                      {workWallSort === "latest"
                        ? "最新优先"
                        : workWallSort === "volume"
                          ? "按数量排序"
                          : "按场景排序"}
                    </span>
                  </div>

                  <div className="absolute inset-x-0 bottom-0 p-6">
                    <p className="text-[11px] uppercase tracking-[0.24em] text-accent">
                      Selected Batch
                    </p>
                    <h3 className="mt-3 max-w-[80%] font-display text-[34px] tracking-[-0.05em] text-ivory">
                      {highlightedScene?.tagline ?? "回到对应场景继续编辑"}
                    </h3>
                    <p className="mt-3 max-w-[80%] text-sm leading-7 text-ivory/76">
                      {highlightedBatch?.lead.promptSummary}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.16em] text-ivory/75">
                      <span className="rounded-full border border-white/10 bg-black/35 px-2 py-1">
                        {highlightedBatch?.records.length ?? 0} 张作品
                      </span>
                      <span className="rounded-full border border-white/10 bg-black/35 px-2 py-1">
                        {highlightedBatch?.lead.params.size}
                      </span>
                      <span className="rounded-full border border-white/10 bg-black/35 px-2 py-1">
                        {highlightedBatch?.lead.model}
                      </span>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-3">
                      {highlightedBatch ? (
                        <button
                          type="button"
                          onClick={() => handlePreviewBatch(highlightedBatch)}
                          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/35 px-4 py-3 text-sm text-ivory/88 backdrop-blur transition hover:border-accent/25 hover:text-accent"
                        >
                          预览该批次
                          <ArrowUpRight size={14} />
                        </button>
                      ) : null}
                      {highlightedBatch ? (
                        <button
                          type="button"
                          onClick={() => handleOpenBatch(highlightedBatch)}
                          className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-medium text-black transition hover:bg-accent-hi"
                        >
                          进入该批次
                          <ArrowUpRight size={14} />
                        </button>
                      ) : null}
                      <Link
                        to="/history"
                        className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/35 px-4 py-3 text-sm text-ivory/88 backdrop-blur transition hover:border-accent/25 hover:text-accent"
                      >
                        打开历史页
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>

              <div className="grid auto-rows-[120px] grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
                {featuredBatches.map((batch, index) => {
                  const scene = getSceneById(batch.lead.sceneId);
                  const layoutClassName = [
                    "xl:col-span-3 xl:row-span-2",
                    "xl:col-span-3 xl:row-span-2",
                    "xl:col-span-2 xl:row-span-2",
                    "xl:col-span-4 xl:row-span-2",
                    "xl:col-span-3 xl:row-span-2",
                    "xl:col-span-3 xl:row-span-2"
                  ][index] ?? "xl:col-span-3 xl:row-span-2";

                  return (
                    <WorkWallCard
                      key={batch.id}
                      batch={batch}
                      scene={scene}
                      layoutClassName={layoutClassName}
                      onPreview={handlePreviewBatch}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="border-t border-ink-border pt-8" aria-label="最近创作">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[20px] font-semibold tracking-[-0.03em] text-ink-text">
              最近创作
            </h3>
            {records.length > 0 ? (
              <Link
                to="/history"
                className="text-sm font-medium text-accent transition hover:opacity-80"
              >
                查看全部 →
              </Link>
            ) : null}
          </div>
          {records.length === 0 ? (
            <div className="flex h-[140px] items-center justify-center rounded-[26px] border border-dashed border-ink-border bg-ink-surface/50">
              <div className="flex flex-col items-center gap-2 text-ink-sub">
                <Images size={24} />
                <p className="text-sm">还没有作品，从上方场景开始创作</p>
              </div>
            </div>
          ) : (
            <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
              {records.map((record) => (
                <RecentTile
                  key={record.id ?? record.createdAt}
                  record={record}
                  onOpen={handleOpenRecord}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <BatchPreviewModal
        open={Boolean(previewBatch)}
        batch={previewBatch}
        onClose={() => setPreviewBatch(null)}
        onOpenWorkspace={handleOpenBatch}
      />
    </div>
  );
}

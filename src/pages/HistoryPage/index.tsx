import { useMemo, useState } from "react";
import { ArrowUpDown, Clock3, Filter, Images, RotateCcw, Search, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { BatchPreviewModal } from "@/components/shared/BatchPreviewModal";
import { db } from "@/db";
import type { GenerationRecord } from "@/db/schema";
import { DataCard } from "@/components/shared/DataCard";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { useLiveQueryState } from "@/lib/data/useLiveQueryState";
import { stashGeneratorDraft } from "@/lib/generator-session";
import { buildHistoryBatches, type HistoryBatch } from "@/lib/history-batches";
import { getSceneById } from "@/features/scenes/scene-config";

type HistoryGroup = {
  id: string;
  label: string;
  hint: string;
  batches: HistoryBatch[];
};

function HistoryBatchCard({
  batch,
  onPreview,
  onRecall,
  onDelete
}: {
  batch: HistoryBatch;
  onPreview: (batch: HistoryBatch) => void;
  onRecall: (record: GenerationRecord) => void;
  onDelete: (records: GenerationRecord[]) => Promise<void>;
}) {
  const scene = getSceneById(batch.lead.sceneId);

  return (
    <article className="overflow-hidden rounded-[28px] border border-ink-border bg-ink-surface/70 shadow-card">
      <button
        type="button"
        onClick={() => onPreview(batch)}
        className="group relative block aspect-[16/10] w-full overflow-hidden bg-ink-bg/60 text-left"
      >
        {batch.lead.imageUrl ? (
          <img
            src={batch.lead.imageUrl}
            alt={batch.lead.promptSummary}
            className="h-full w-full object-cover transition duration-700 ease-layout group-hover:scale-[1.03]"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/15 to-black/70" />
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          <span className="rounded-full border border-accent/25 bg-black/45 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-accent backdrop-blur">
            {scene?.name ?? batch.lead.sceneId}
          </span>
          <span className="rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-ivory/80 backdrop-blur">
            {batch.records.length} 张
          </span>
        </div>
        {batch.records.length > 1 ? (
          <div className="absolute bottom-4 right-4 flex -space-x-3">
            {batch.records.slice(0, 4).map((record, index) => (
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
        <p className="absolute bottom-4 left-4 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-accent opacity-0 transition-all duration-300 ease-layout group-hover:opacity-100">
          预览该批次
        </p>
      </button>
      <div className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] uppercase tracking-[0.18em] text-accent">
            {scene?.tagline ?? batch.lead.sceneId}
          </p>
          <p className="text-[11px] text-ink-muted">
            {new Date(batch.createdAt).toLocaleString("zh-CN")}
          </p>
        </div>
        <h3 className="font-display text-[28px] tracking-[-0.05em] text-ink-text">
          {scene?.name ?? batch.lead.sceneId}
        </h3>
        <p className="line-clamp-3 text-sm leading-7 text-ink-sub">{batch.lead.promptSummary}</p>
        <div className="flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.16em] text-ink-muted">
          <span className="rounded-full border border-ink-border px-2 py-1">
            {batch.lead.params.size}
          </span>
          <span className="rounded-full border border-ink-border px-2 py-1">
            {batch.lead.params.quality}
          </span>
          <span className="rounded-full border border-ink-border px-2 py-1">
            {batch.lead.model}
          </span>
          <span className="rounded-full border border-ink-border px-2 py-1">
            <Images size={12} className="mr-1 inline-block" />
            {batch.records.length}
          </span>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-ink-border pt-4">
          <button
            type="button"
            onClick={() => onRecall(batch.lead)}
            className="inline-flex items-center gap-2 rounded-full border border-ink-border px-4 py-2 text-sm text-ink-text transition hover:border-accent/30 hover:text-accent"
          >
            <RotateCcw size={14} />
            打开本批次
          </button>
          <button
            type="button"
            onClick={() => void onDelete(batch.records)}
            className="inline-flex items-center gap-2 rounded-full border border-err/20 px-4 py-2 text-sm text-err transition hover:bg-err/10"
          >
            <Trash2 size={14} />
            删除本批次
          </button>
        </div>
      </div>
    </article>
  );
}

export function HistoryPage() {
  const navigate = useNavigate();
  const [previewBatch, setPreviewBatch] = useState<HistoryBatch | null>(null);
  const [sceneFilter, setSceneFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "7d" | "30d">("all");
  const [sortMode, setSortMode] = useState<"latest" | "volume" | "scene">("latest");
  const [query, setQuery] = useState("");

  const records = useLiveQueryState<GenerationRecord[]>(
    () => db.generations.orderBy("createdAt").reverse().toArray(),
    [],
    [],
  );

  const batches = useMemo(() => buildHistoryBatches(records), [records]);
  const uniqueSceneCount = useMemo(
    () => new Set(batches.map((batch) => batch.lead.sceneId)).size,
    [batches],
  );
  const sceneOptions = useMemo(
    () =>
      batches
        .map((batch) => getSceneById(batch.lead.sceneId))
        .filter((scene, index, array): scene is NonNullable<typeof scene> => {
          if (!scene) {
            return false;
          }

          return array.findIndex((item) => item?.id === scene.id) === index;
        }),
    [batches],
  );
  const normalizedQuery = query.trim().toLowerCase();
  const filteredBatches = useMemo(() => {
    return batches.filter((batch) => {
      const matchesScene = sceneFilter === "all" || batch.lead.sceneId === sceneFilter;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        batch.lead.promptSummary.toLowerCase().includes(normalizedQuery) ||
        (getSceneById(batch.lead.sceneId)?.name ?? "")
          .toLowerCase()
          .includes(normalizedQuery);

      const age = Date.now() - batch.createdAt;
      const matchesDate =
        dateFilter === "all" ||
        (dateFilter === "today" && age <= 24 * 60 * 60 * 1000) ||
        (dateFilter === "7d" && age <= 7 * 24 * 60 * 60 * 1000) ||
        (dateFilter === "30d" && age <= 30 * 24 * 60 * 60 * 1000);

      return matchesScene && matchesQuery && matchesDate;
    });
  }, [batches, sceneFilter, normalizedQuery, dateFilter]);
  const sortedBatches = useMemo(() => {
    const next = [...filteredBatches];

    next.sort((left, right) => {
      if (sortMode === "volume") {
        return right.records.length - left.records.length || right.createdAt - left.createdAt;
      }

      if (sortMode === "scene") {
        const leftScene = getSceneById(left.lead.sceneId)?.name ?? left.lead.sceneId;
        const rightScene = getSceneById(right.lead.sceneId)?.name ?? right.lead.sceneId;

        return leftScene.localeCompare(rightScene, "zh-CN") || right.createdAt - left.createdAt;
      }

      return right.createdAt - left.createdAt;
    });

    return next;
  }, [filteredBatches, sortMode]);
  const groupedBatches = useMemo<HistoryGroup[]>(() => {
    if (sortedBatches.length === 0) {
      return [];
    }

    if (sortMode === "scene") {
      const groups = new Map<string, HistoryGroup>();

      sortedBatches.forEach((batch) => {
        const scene = getSceneById(batch.lead.sceneId);
        const key = scene?.id ?? batch.lead.sceneId;
        const existing = groups.get(key);

        if (existing) {
          existing.batches.push(batch);
          return;
        }

        groups.set(key, {
          id: key,
          label: scene?.name ?? batch.lead.sceneId,
          hint: scene?.tagline ?? `${scene?.description ?? "该场景的历史批次"}`,
          batches: [batch]
        });
      });

      return Array.from(groups.values());
    }

    if (sortMode === "volume") {
      const groups = new Map<number, HistoryBatch[]>();

      sortedBatches.forEach((batch) => {
        const existing = groups.get(batch.records.length);

        if (existing) {
          existing.push(batch);
          return;
        }

        groups.set(batch.records.length, [batch]);
      });

      return Array.from(groups.entries()).map(([count, grouped]) => ({
        id: `volume-${count}`,
        label: `${count} 张作品`,
        hint: count === 1 ? "单张批次" : `每批包含 ${count} 张作品`,
        batches: grouped
      }));
    }

    const now = Date.now();
    const dateGroups = [
      {
        id: "today",
        label: "今天",
        hint: "24 小时内生成的批次",
        matches: (createdAt: number) => now - createdAt <= 24 * 60 * 60 * 1000
      },
      {
        id: "week",
        label: "最近 7 天",
        hint: "适合快速回看近几天的结果",
        matches: (createdAt: number) =>
          now - createdAt > 24 * 60 * 60 * 1000 && now - createdAt <= 7 * 24 * 60 * 60 * 1000
      },
      {
        id: "month",
        label: "最近 30 天",
        hint: "更早但仍较新的批次",
        matches: (createdAt: number) =>
          now - createdAt > 7 * 24 * 60 * 60 * 1000 &&
          now - createdAt <= 30 * 24 * 60 * 60 * 1000
      },
      {
        id: "earlier",
        label: "更早",
        hint: "30 天之前的历史批次",
        matches: (createdAt: number) => now - createdAt > 30 * 24 * 60 * 60 * 1000
      }
    ];

    return dateGroups
      .map((group) => ({
        ...group,
        batches: sortedBatches.filter((batch) => group.matches(batch.createdAt))
      }))
      .filter((group) => group.batches.length > 0);
  }, [sortedBatches, sortMode]);
  const filteredSceneCount = useMemo(
    () => new Set(filteredBatches.map((batch) => batch.lead.sceneId)).size,
    [filteredBatches],
  );
  const totalVisibleWorks = useMemo(
    () => filteredBatches.reduce((sum, batch) => sum + batch.records.length, 0),
    [filteredBatches],
  );
  const hasActiveControls =
    sceneFilter !== "all" ||
    dateFilter !== "all" ||
    normalizedQuery.length > 0 ||
    sortMode !== "latest";

  async function handleDeleteBatch(batchRecords: GenerationRecord[]) {
    const ids = batchRecords
      .map((record) => record.id)
      .filter((recordId): recordId is number => typeof recordId === "number");

    if (ids.length === 0) {
      return;
    }

    const previewedCreatedAt = previewBatch?.createdAt;

    if (typeof previewedCreatedAt === "number" && batchRecords.some((record) => record.createdAt === previewedCreatedAt)) {
      setPreviewBatch(null);
    }

    await db.generations.bulkDelete(ids);
  }

  function handleRecall(record: GenerationRecord) {
    stashGeneratorDraft({
      sceneId: record.sceneId,
      prompt: record.prompt,
      params: record.params,
      historyBatchCreatedAt: record.createdAt,
      historyRecordId: typeof record.id === "number" ? record.id : undefined
    });
    navigate(`/app/${record.sceneId}`);
  }

  function handleResetControls() {
    setSceneFilter("all");
    setDateFilter("all");
    setSortMode("latest");
    setQuery("");
  }

  function handlePreviewBatch(batch: HistoryBatch) {
    setPreviewBatch(batch);
  }

  return (
    <div className="px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <SectionHeading
          eyebrow="History"
          title="历史记录"
          description="这里已经接上真实本地记录。每次生成成功都会把 prompt、参数、返回图片和模型信息写进 IndexedDB。"
        />

        <div className="grid gap-4 md:grid-cols-3">
          <DataCard
            title="记录数"
            value={String(records.length)}
            hint="数据源来自 Dexie.generations。"
            icon={<Clock3 size={18} />}
          />
          <DataCard
            title="批次数"
            value={String(batches.length)}
            hint="按 createdAt 把同一次生成的多张图聚合成一批。"
          />
          <DataCard
            title="场景数"
            value={String(uniqueSceneCount)}
            hint="当前历史里覆盖过的场景数量。"
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="xl:sticky xl:top-6 xl:self-start">
            <div className="space-y-4 rounded-[30px] border border-ink-border bg-ink-surface/70 p-5 shadow-card">
              <div>
                <p className="text-[11px] uppercase tracking-[0.22em] text-accent">History Filters</p>
                <h2 className="mt-3 font-display text-[30px] tracking-[-0.05em] text-ink-text">
                  批次浏览
                </h2>
                <p className="mt-3 text-sm leading-7 text-ink-sub">
                  按场景、时间和关键词筛选历史批次，再回到对应工作台继续编辑。
                </p>
              </div>

              <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-1">
                <DataCard
                  title="筛选结果"
                  value={String(filteredBatches.length)}
                  hint="当前条件下可见的批次数。"
                />
                <DataCard
                  title="场景覆盖"
                  value={String(filteredSceneCount)}
                  hint="筛选结果内包含的场景数。"
                />
                <DataCard
                  title="批次作品"
                  value={String(filteredBatches.reduce((sum, batch) => sum + batch.records.length, 0))}
                  hint="当前筛选结果内的作品总张数。"
                />
              </div>

              <div className="relative">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索场景名或 prompt 摘要"
                  className="h-11 w-full rounded-[18px] border border-ink-border bg-ink-bg/70 pl-10 pr-3 text-sm text-ink-text outline-none transition placeholder:text-ink-muted focus:border-accent/35"
                />
              </div>

              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                  <Filter size={12} />
                  场景
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "all", label: "全部", count: batches.length },
                    ...sceneOptions.map((scene) => ({
                      id: scene.id,
                      label: scene.name,
                      count: batches.filter((batch) => batch.lead.sceneId === scene.id).length
                    }))
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSceneFilter(option.id)}
                      className={`rounded-full border px-3 py-2 text-xs transition ${
                        sceneFilter === option.id
                          ? "border-accent/35 bg-accent/10 text-accent"
                          : "border-ink-border bg-ink-elevated text-ink-sub hover:text-ink-text"
                      }`}
                    >
                      {option.label} · {option.count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-[11px] uppercase tracking-[0.18em] text-ink-muted">时间</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: "all", label: "全部时间" },
                    { value: "today", label: "24 小时" },
                    { value: "7d", label: "7 天" },
                    { value: "30d", label: "30 天" }
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setDateFilter(option.value as typeof dateFilter)}
                      className={`rounded-[18px] border px-3 py-3 text-xs transition ${
                        dateFilter === option.value
                          ? "border-accent/35 bg-accent/10 text-accent"
                          : "border-ink-border bg-ink-bg/60 text-ink-sub hover:text-ink-text"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                  <ArrowUpDown size={12} />
                  排序
                </p>
                <div className="grid gap-2">
                  {[
                    { value: "latest", label: "最新优先" },
                    { value: "volume", label: "按批次张数" },
                    { value: "scene", label: "按场景分组" }
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSortMode(option.value as typeof sortMode)}
                      className={`rounded-[18px] border px-3 py-3 text-xs transition ${
                        sortMode === option.value
                          ? "border-accent/35 bg-accent/10 text-accent"
                          : "border-ink-border bg-ink-bg/60 text-ink-sub hover:text-ink-text"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {hasActiveControls ? (
                <button
                  type="button"
                  onClick={handleResetControls}
                  className="inline-flex h-11 items-center justify-center rounded-[18px] border border-ink-border bg-ink-bg/60 px-4 text-sm text-ink-text transition hover:border-accent/30 hover:text-accent"
                >
                  重置筛选
                </button>
              ) : null}
            </div>
          </aside>

          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-[28px] border border-ink-border bg-ink-surface/55 p-5 shadow-card md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.22em] text-accent">View State</p>
                <h3 className="mt-3 font-display text-[24px] tracking-[-0.05em] text-ink-text">
                  当前可见 {filteredBatches.length} 个批次
                </h3>
                <p className="mt-2 text-sm leading-7 text-ink-sub">
                  共 {totalVisibleWorks} 张作品，按
                  {sortMode === "latest"
                    ? "时间"
                    : sortMode === "volume"
                      ? "批次张数"
                      : "场景"}
                  组织浏览。
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2">
                  Scene · {sceneFilter === "all" ? "全部" : getSceneById(sceneFilter)?.name ?? sceneFilter}
                </span>
                <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2">
                  Date ·
                  {dateFilter === "all"
                    ? " 全部"
                    : dateFilter === "today"
                      ? " 24h"
                      : dateFilter === "7d"
                        ? " 7d"
                        : " 30d"}
                </span>
              </div>
            </div>

            {filteredBatches.length === 0 ? (
              <article className="rounded-[28px] border border-dashed border-ink-border bg-ink-surface/50 p-6 text-sm text-ink-sub">
                {batches.length === 0
                  ? "当前还没有历史记录。配置 API 后在工作台生成图片，这里会自动出现作品。"
                  : "当前筛选条件下没有匹配批次，试试切换场景、时间或搜索词。"}
              </article>
            ) : (
              groupedBatches.map((group) => (
                <section key={group.id} className="space-y-4">
                  <div className="rounded-[24px] border border-ink-border bg-ink-surface/45 px-5 py-4 shadow-card">
                    <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
                          Group
                        </p>
                        <h3 className="mt-2 font-display text-[26px] tracking-[-0.05em] text-ink-text">
                          {group.label}
                        </h3>
                      </div>
                      <div className="text-sm leading-7 text-ink-sub">
                        {group.hint} · {group.batches.length} 个批次
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {group.batches.map((batch) => (
                      <HistoryBatchCard
                        key={batch.id}
                        batch={batch}
                        onPreview={handlePreviewBatch}
                        onRecall={handleRecall}
                        onDelete={handleDeleteBatch}
                      />
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      </div>

      <BatchPreviewModal
        open={Boolean(previewBatch)}
        batch={previewBatch}
        onClose={() => setPreviewBatch(null)}
        onOpenWorkspace={(batch, activeResultIndex, activeRecordId) => {
          setPreviewBatch(null);
          stashGeneratorDraft({
            sceneId: batch.lead.sceneId,
            prompt: batch.lead.prompt,
            params: batch.lead.params,
            historyBatchCreatedAt: batch.createdAt,
            historyResultIndex: activeResultIndex,
            historyRecordId: activeRecordId
          });
          navigate(`/app/${batch.lead.sceneId}`);
        }}
      />
    </div>
  );
}

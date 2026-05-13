import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent
} from "react";
import {
  ArrowUpRight,
  Check,
  Clock3,
  Copy,
  Images,
  MoveHorizontal,
  Sparkles,
  X
} from "lucide-react";
import { getSceneById } from "@/features/scenes/scene-config";
import type { HistoryBatch } from "@/lib/history-batches";
import { cn } from "@/lib/utils/cn";

type BatchPreviewModalProps = {
  open: boolean;
  batch: HistoryBatch | null;
  onClose: () => void;
  onOpenWorkspace: (batch: HistoryBatch, activeResultIndex: number, activeRecordId?: number) => void;
};

function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function buildReferenceLabel(src: string, index: number) {
  if (src.startsWith("data:image/")) {
    return `上传 ${index + 1}`;
  }

  try {
    const parsed = new URL(src);
    return parsed.hostname.replace(/^www\./, "") || `参考 ${index + 1}`;
  } catch {
    return `参考 ${index + 1}`;
  }
}

export function BatchPreviewModal({
  open,
  batch,
  onClose,
  onOpenWorkspace
}: BatchPreviewModalProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeReferenceIndex, setActiveReferenceIndex] = useState(0);
  const [viewMode, setViewMode] = useState<"result" | "compare">("result");
  const [comparePosition, setComparePosition] = useState(58);
  const [compareDragActive, setCompareDragActive] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const compareStageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !batch) {
      return;
    }

    setActiveIndex(0);
  }, [open, batch]);

  useEffect(() => {
    if (!open || batch === null) {
      return;
    }

    const activeBatch = batch;

    const previousOverflow = document.body.style.overflow;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }

      if (activeBatch.records.length <= 1) {
        return;
      }

      if (event.key === "ArrowRight") {
        setActiveIndex((current) => (current + 1) % activeBatch.records.length);
      }

      if (event.key === "ArrowLeft") {
        setActiveIndex(
          (current) => (current - 1 + activeBatch.records.length) % activeBatch.records.length,
        );
      }
    }

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, batch, onClose]);

  if (!open || !batch) {
    return null;
  }

  const scene = getSceneById(batch.lead.sceneId);
  const activeRecord = batch.records[activeIndex] ?? batch.lead;
  const createdAtLabel = new Date(batch.createdAt).toLocaleString("zh-CN");
  const referencePreviewItems = useMemo(
    () =>
      activeRecord.params.referenceImageUrls.map((src, index) => ({
        id: `${index}-${src.slice(0, 24)}`,
        src,
        label: buildReferenceLabel(src, index)
      })),
    [activeRecord],
  );
  const primaryReferenceSrc = referencePreviewItems[activeReferenceIndex]?.src ?? null;
  const canCompare = Boolean(primaryReferenceSrc && activeRecord.imageUrl);

  useEffect(() => {
    setActiveReferenceIndex(0);
    setComparePosition(58);
    setCompareDragActive(false);
    setCopyState("idle");
    setViewMode(referencePreviewItems.length > 0 ? "compare" : "result");
  }, [activeIndex, referencePreviewItems.length]);

  useEffect(() => {
    if (copyState !== "copied") {
      return;
    }

    const timeout = window.setTimeout(() => setCopyState("idle"), 1800);

    return () => window.clearTimeout(timeout);
  }, [copyState]);

  function updateComparePositionFromClientX(clientX: number) {
    const rect = compareStageRef.current?.getBoundingClientRect();

    if (!rect || rect.width === 0) {
      return;
    }

    const next = ((clientX - rect.left) / rect.width) * 100;
    setComparePosition(Math.round(clampNumber(next, 0, 100)));
  }

  function handleComparePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!canCompare) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setCompareDragActive(true);
    updateComparePositionFromClientX(event.clientX);
  }

  function handleComparePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!compareDragActive) {
      return;
    }

    updateComparePositionFromClientX(event.clientX);
  }

  function handleComparePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    setCompareDragActive(false);
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(activeRecord.prompt);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="批次预览"
        className="result-stage-enter relative z-10 flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[34px] border border-ink-border bg-ink-modal shadow-overlay"
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink-border px-5 py-4 md:px-6">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.24em] text-accent">Batch Preview</p>
            <h2 className="mt-2 truncate font-display text-[28px] tracking-[-0.05em] text-ink-text">
              {scene?.name ?? batch.lead.sceneId}
            </h2>
            <p className="mt-2 text-sm text-ink-sub">
              {scene?.tagline ?? "查看这一批作品，再回到工作台继续编辑。"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭批次预览"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-ink-border bg-ink-bg/60 text-ink-sub transition hover:border-accent/30 hover:text-accent"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 md:p-6 lg:grid-cols-[minmax(0,1.3fr)_360px]">
          <section className="space-y-4">
            <div className="rounded-[28px] border border-ink-border bg-ink-surface/75 p-4 shadow-card">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-accent">Selected Work</p>
                  <p className="mt-2 text-sm leading-7 text-ink-sub">{activeRecord.promptSummary}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canCompare ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setViewMode("compare")}
                        className={cn(
                          "rounded-full border px-3 py-2 text-[11px] uppercase tracking-[0.16em] transition",
                          viewMode === "compare"
                            ? "border-accent/35 bg-accent/10 text-accent"
                            : "border-ink-border bg-ink-bg/60 text-ink-sub hover:text-ink-text",
                        )}
                      >
                        对照模式
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("result")}
                        className={cn(
                          "rounded-full border px-3 py-2 text-[11px] uppercase tracking-[0.16em] transition",
                          viewMode === "result"
                            ? "border-accent/35 bg-accent/10 text-accent"
                            : "border-ink-border bg-ink-bg/60 text-ink-sub hover:text-ink-text",
                        )}
                      >
                        单图查看
                      </button>
                    </>
                  ) : null}
                  {activeRecord.imageUrl ? (
                    <a
                      href={activeRecord.imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-full border border-ink-border px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-ink-text transition hover:border-accent/30 hover:text-accent"
                    >
                      打开大图
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[30px] border border-ink-border bg-ink-surface shadow-card">
              {viewMode === "compare" && canCompare && activeRecord.imageUrl ? (
                <div className="p-4">
                  <div
                    ref={compareStageRef}
                    onPointerDown={handleComparePointerDown}
                    onPointerMove={handleComparePointerMove}
                    onPointerUp={handleComparePointerUp}
                    onLostPointerCapture={() => setCompareDragActive(false)}
                    className={cn(
                      "relative aspect-[16/10] overflow-hidden rounded-[24px] border border-ink-border bg-black/30",
                      "cursor-ew-resize select-none",
                      compareDragActive && "shadow-glow",
                    )}
                  >
                    <img
                      src={primaryReferenceSrc ?? undefined}
                      alt="参考图"
                      className="h-full w-full object-cover"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 0 0 ${comparePosition}%)` }}
                    >
                      <img
                        src={activeRecord.imageUrl}
                        alt={activeRecord.promptSummary}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div
                      className="absolute left-4 top-4 rounded-full border border-white/10 bg-black/55 px-3 py-1 text-[11px] uppercase tracking-[0.16em] text-ivory/85 backdrop-blur transition-all duration-300 ease-layout"
                      style={{
                        opacity: comparePosition < 86 ? 1 : 0.55,
                        transform: `translateX(${(comparePosition - 50) * 0.12}px)`
                      }}
                    >
                      参考图
                    </div>
                    <div
                      className="absolute right-4 top-4 rounded-full border border-accent/25 bg-black/55 px-3 py-1 text-[11px] uppercase tracking-[0.16em] text-accent backdrop-blur transition-all duration-300 ease-layout"
                      style={{
                        opacity: comparePosition > 14 ? 1 : 0.55,
                        transform: `translateX(${(50 - comparePosition) * 0.12}px)`
                      }}
                    >
                      AI 结果
                    </div>

                    <div
                      className="pointer-events-none absolute inset-y-0 z-10"
                      style={{ left: `${comparePosition}%` }}
                    >
                      <div className="relative h-full">
                        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/70 shadow-[0_0_16px_rgba(255,255,255,0.32)]" />
                        <div className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-black/75 text-white shadow-card backdrop-blur">
                          <MoveHorizontal size={16} />
                        </div>
                      </div>
                    </div>

                    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4">
                      <div className="rounded-full border border-white/10 bg-black/60 px-4 py-2 text-[11px] uppercase tracking-[0.18em] text-ivory/85 backdrop-blur">
                        拖动画面比较细节
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
                    <span className="text-[11px] uppercase tracking-[0.18em] text-ink-muted">原图</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={comparePosition}
                      onChange={(event) => setComparePosition(Number(event.target.value))}
                      className="compare-range h-2 w-full cursor-pointer appearance-none rounded-full bg-ink-elevated"
                      aria-label="拖动比较参考图和生成结果"
                    />
                    <span className="text-[11px] uppercase tracking-[0.18em] text-ink-muted">效果</span>
                    <div className="flex flex-wrap gap-2">
                      {[25, 50, 75].map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setComparePosition(value)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.16em] transition",
                            comparePosition === value
                              ? "border-accent/35 bg-accent/10 text-accent"
                              : "border-ink-border bg-ink-elevated text-ink-sub hover:text-ink-text",
                          )}
                        >
                          {value}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="relative aspect-[16/10] overflow-hidden bg-ink-bg/70">
                  {activeRecord.imageUrl ? (
                    <img
                      src={activeRecord.imageUrl}
                      alt={activeRecord.promptSummary}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(201,169,110,0.2),transparent_35%),linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.01))]" />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/20 to-black/80" />

                  <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                    <span className="rounded-full border border-accent/25 bg-black/45 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-accent backdrop-blur">
                      {scene?.name ?? batch.lead.sceneId}
                    </span>
                    <span className="rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-ivory/80 backdrop-blur">
                      {batch.records.length} 张
                    </span>
                    <span className="rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-ivory/80 backdrop-blur">
                      {activeIndex + 1} / {batch.records.length}
                    </span>
                  </div>

                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <p className="text-[11px] uppercase tracking-[0.22em] text-accent">Result View</p>
                    <p className="mt-3 max-w-[82%] text-sm leading-7 text-ivory/78">
                      {activeRecord.promptSummary}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {referencePreviewItems.length > 0 ? (
              <article className="rounded-[26px] border border-ink-border bg-ink-surface/75 p-4 shadow-card">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-accent">References</p>
                    <p className="mt-2 text-sm text-ink-sub">当前作品关联的参考图素材。</p>
                  </div>
                  <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                    {referencePreviewItems.length} 张
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {referencePreviewItems.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveReferenceIndex(index);
                        if (activeRecord.imageUrl) {
                          setViewMode("compare");
                        }
                      }}
                      className={cn(
                        "group overflow-hidden rounded-[22px] border text-left transition",
                        activeReferenceIndex === index
                          ? "border-accent/45 shadow-glow"
                          : "border-ink-border bg-ink-bg/60 hover:border-accent/25",
                      )}
                    >
                      <div className="relative aspect-square overflow-hidden">
                        <img
                          src={item.src}
                          alt={item.label}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent" />
                        <span className="absolute left-3 bottom-3 rounded-full border border-white/10 bg-black/45 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-ivory/82 backdrop-blur">
                          {item.label}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </article>
            ) : null}

            {batch.records.length > 1 ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {batch.records.map((record, index) => (
                  <button
                    key={`${record.createdAt}-${index}`}
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    className={`group relative overflow-hidden rounded-[22px] border text-left transition ${
                      activeIndex === index
                        ? "border-accent/45 shadow-glow"
                        : "border-ink-border bg-ink-surface hover:border-accent/25"
                    }`}
                  >
                    <div className="relative aspect-square overflow-hidden bg-ink-bg/60">
                      {record.imageUrl ? (
                        <img
                          src={record.imageUrl}
                          alt={record.promptSummary}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(201,169,110,0.2),transparent_35%),linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.01))]" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
                      <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-black/45 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-ivory/82 backdrop-blur">
                        #{index + 1}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <aside className="space-y-4">
            <article className="rounded-[26px] border border-ink-border bg-ink-surface/75 p-5 shadow-card">
              <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Scene Brief</p>
              <h3 className="mt-3 font-display text-[26px] tracking-[-0.05em] text-ink-text">
                {scene?.tagline ?? "继续编辑这个批次"}
              </h3>
              <p className="mt-3 text-sm leading-7 text-ink-sub">
                {scene?.outputFocus ?? "在工作台里继续查看、对比和扩展这一批作品。"}
              </p>
            </article>

            <article className="rounded-[26px] border border-ink-border bg-ink-surface/75 p-5 shadow-card">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                <Clock3 size={12} />
                批次信息
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2">
                  {createdAtLabel}
                </span>
                <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2">
                  {activeRecord.params.size}
                </span>
                <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2">
                  {activeRecord.params.quality}
                </span>
                <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2">
                  {activeRecord.model}
                </span>
                <span className="rounded-full border border-ink-border bg-ink-bg/60 px-3 py-2">
                  <Images size={12} className="mr-1 inline-block" />
                  {batch.records.length}
                </span>
              </div>
            </article>

            <article className="rounded-[26px] border border-ink-border bg-ink-surface/75 p-5 shadow-card">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                  <Sparkles size={12} />
                  Prompt
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-2 text-[11px] uppercase tracking-[0.16em] transition",
                    copyState === "copied"
                      ? "border-accent/35 bg-accent/10 text-accent"
                      : copyState === "error"
                        ? "border-err/30 bg-err/10 text-err"
                        : "border-ink-border bg-ink-bg/60 text-ink-sub hover:text-ink-text",
                  )}
                >
                  {copyState === "copied" ? <Check size={12} /> : <Copy size={12} />}
                  {copyState === "copied"
                    ? "已复制"
                    : copyState === "error"
                      ? "复制失败"
                      : "复制 Prompt"}
                </button>
              </div>
              <div className="mt-4 max-h-[220px] overflow-y-auto rounded-[22px] border border-ink-border bg-ink-bg/70 p-4 text-sm leading-7 text-ink-sub">
                {activeRecord.prompt}
              </div>
            </article>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWorkspace(
                  batch,
                  activeIndex,
                  typeof activeRecord.id === "number" ? activeRecord.id : undefined,
                );
              }}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[18px] bg-accent px-4 text-sm font-medium text-black transition hover:bg-accent-hi"
            >
              回到工作台继续编辑
              <ArrowUpRight size={14} />
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}

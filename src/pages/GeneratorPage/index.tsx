import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  Expand,
  ImageOff,
  Link as LinkIcon,
  Lock,
  Maximize2,
  PenLine,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  TriangleAlert,
  Upload,
  X
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { db } from "@/db";
import type { GenerationParams, GenerationRecord, PromptTemplateRecord } from "@/db/schema";
import { getSceneById, type SceneDefinition } from "@/features/scenes/scene-config";
import { generateImages } from "@/lib/api/images";
import {
  countOptions,
  imageModelOptions,
  modeOptions,
  qualityOptions,
  sizeOptions,
  type CountValue,
  type QualityValue,
  type SizeOption
} from "@/lib/generation-options";
import {
  getBrowserRequestUrl,
  normalizeBrowserFetchError,
  resolveChatEndpoint
} from "@/lib/api/browser-request";
import { createPromptTemplate, markPromptTemplateUsed } from "@/lib/data/prompt-templates";
import { useLiveQueryState } from "@/lib/data/useLiveQueryState";
import { takeGeneratorDraft } from "@/lib/generator-session";
import { buildHistoryBatches, type HistoryBatch } from "@/lib/history-batches";
import {
  showcaseCaseGridSceneIds,
  sourceShowcaseBySceneId,
  type SourceShowcasePair
} from "@/lib/showcase-source";
import { cn } from "@/lib/utils/cn";
import { useSettingsStore } from "@/stores/settings.store";

const maxPromptLength = 1000;
const maxReferenceImages = 5;
const fixedApiBaseUrl = "https://api.tutujin.app/v1";
const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])'
].join(",");
const modelOptions = imageModelOptions;
const rewriteModelOptions = [
  { value: "gpt-4o-mini", label: "GPT-4o mini · 默认" },
  { value: "gpt-5.2-chat", label: "GPT-5.2 Chat" },
  { value: "gpt-5.5", label: "GPT-5.5" }
] as const;
const whiteBackgroundRule =
  "强制要求：纯白背景 RGB(255,255,255)，无任何阴影或渐变，严格符合亚马逊 / Temu / SHEIN 主图白底规范。";

type ReferencePreviewItem = {
  id: string;
  src: string;
  source: "url" | "upload";
  removeIndex: number;
  label: string;
};

type ChatCompletionsResponse = {
  choices?: Array<{
    message?: {
      content?:
        | string
        | Array<{
          type?: string;
          text?: string;
        }>;
    };
  }>;
  error?: {
    message?: string;
  };
};

function buildPrompt(
  scene: SceneDefinition,
  basePrompt: string,
  presets: string[],
  mode: GenerationParams["mode"],
) {
  const lines: string[] = [];

  if (scene.systemPrompt) {
    lines.push(scene.systemPrompt);
  }

  if (presets.length > 0) {
    lines.push(...presets);
  }

  if (mode === "whiteBackground") {
    lines.push(whiteBackgroundRule);
  }

  if (basePrompt.trim()) {
    lines.push(`用户具体需求：${basePrompt.trim()}`);
  }

  if (scene.negativePrompt) {
    lines.push(`Negative: ${scene.negativePrompt}`);
  }

  return lines.filter(Boolean).join("\n\n");
}

function isInlineImageDataUrl(value: string) {
  return value.startsWith("data:image/");
}

function splitReferenceEntries(entries: string[]) {
  const manualUrls: string[] = [];
  const uploadedDataUrls: string[] = [];

  entries.forEach((entry) => {
    if (isInlineImageDataUrl(entry)) {
      uploadedDataUrls.push(entry);
      return;
    }

    manualUrls.push(entry);
  });

  return { manualUrls, uploadedDataUrls };
}

function buildReferencePreviewLabel(
  src: string,
  index: number,
  source: ReferencePreviewItem["source"],
) {
  if (source === "upload") {
    return `上传 ${index + 1}`;
  }

  try {
    const parsed = new URL(src);
    return parsed.hostname.replace(/^www\./, "") || `参考 ${index + 1}`;
  } catch {
    return `参考 ${index + 1}`;
  }
}

function getFocusableElements(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector)).filter((element) => {
    return element.tabIndex >= 0 && element.getAttribute("aria-hidden") !== "true";
  });
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error(`文件 ${file.name} 不是图片。`));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`读取文件 ${file.name} 失败。`));
    reader.readAsDataURL(file);
  });
}

function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeSize(value: string, fallback: string) {
  return sizeOptions.some((option) => option.value === value) ? value : fallback;
}

function normalizeQuality(value: string, fallback: QualityValue): QualityValue {
  return qualityOptions.some((option) => option.value === value) ? (value as QualityValue) : fallback;
}

type ChatMessageContent =
  | string
  | Array<{
    type?: string;
    text?: string;
  }>
  | undefined;

function extractChatMessageText(content: ChatMessageContent) {
  if (typeof content === "string") {
    return content.trim();
  }

  if (!Array.isArray(content)) {
    return "";
  }

  return content
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("")
    .trim();
}

function normalizeCount(value: number, fallback: CountValue): CountValue {
  return countOptions.includes(value as CountValue) ? (value as CountValue) : fallback;
}

function getPresetMeta(preset: string) {
  const match = preset.match(/^【([^】]+)】(.*)$/);

  if (!match) {
    return { label: preset, detail: "" };
  }

  return {
    label: match[1]?.trim() ?? preset,
    detail: match[2]?.trim() ?? ""
  };
}

function getSizeSwatch(size: (typeof sizeOptions)[number]) {
  const ratio = size.width / size.height;
  let nextHeight = size.height / 1.2;
  let nextWidth = size.width / 1.2;

  if (nextHeight > 32) {
    nextHeight = 32;
    nextWidth = nextHeight * ratio;
  }

  return {
    width: nextWidth,
    height: nextHeight
  };
}

function getShowcaseBeforeImages(pair: SourceShowcasePair) {
  return pair.beforeImages && pair.beforeImages.length > 0 ? pair.beforeImages : [pair.before];
}

function getShowcasePrimaryBeforeImage(pair: SourceShowcasePair) {
  return pair.before;
}

function ShowcaseCaseCard({
  pair,
  index,
  onOpen
}: {
  pair: SourceShowcasePair;
  index: number;
  onOpen: (index: number) => void;
}) {
  const [imageError, setImageError] = useState(false);
  const beforeImageCount = getShowcaseBeforeImages(pair).length;

  return (
    <button
      type="button"
      onClick={() => onOpen(index)}
      aria-label={`查看案例 ${index + 1}${pair.label ? `：${pair.label}` : ""}`}
      className={cn(
        "focus-glow group relative aspect-square cursor-zoom-in overflow-hidden rounded-card border border-ink-border bg-ink-elevated",
        "transition-all duration-200 ease-out hover:border-ink-muted hover:shadow-overlay",
      )}
    >
      {imageError ? (
        <div
          role="img"
          aria-label="图片加载失败"
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-muted"
        >
          <ImageOff size={28} strokeWidth={1.5} aria-hidden="true" />
          <span className="text-[11px]">加载失败</span>
        </div>
      ) : (
        <img
          src={pair.after}
          alt={pair.label ?? `案例 ${index + 1}`}
          loading="lazy"
          decoding="async"
          onError={() => setImageError(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
        />
      )}

      {!imageError ? (
        <>
          <span
            aria-hidden="true"
            className={cn(
              "absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-ctrl border border-white/20 bg-black/55 text-white backdrop-blur-sm",
              "opacity-0 transition-opacity duration-200 group-hover:opacity-100",
            )}
          >
            <Maximize2 size={14} />
          </span>
          {beforeImageCount > 1 ? (
            <span
              aria-hidden="true"
              className="absolute left-2 top-2 rounded-chip border border-white/20 bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm"
            >
              {beforeImageCount} 张原图
            </span>
          ) : null}
          {pair.label ? (
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-2.5 py-2 text-left text-[12px] font-medium text-white truncate",
                "opacity-0 transition-opacity duration-200 group-hover:opacity-100",
              )}
            >
              {pair.label}
            </span>
          ) : null}
        </>
      ) : null}
    </button>
  );
}

function ShowcaseArrowButton({
  direction,
  onClick,
  className,
  ariaLabel,
  iconSize = 18
}: {
  direction: "prev" | "next";
  onClick: () => void;
  className: string;
  ariaLabel: string;
  iconSize?: number;
}) {
  const Icon = direction === "prev" ? ChevronLeft : ChevronRight;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        "focus-glow absolute z-10 flex h-9 w-9 items-center justify-center rounded-full border border-ink-border bg-ink-modal/90 text-ink-text shadow-overlay backdrop-blur transition-colors",
        "hover:bg-ink-modal hover:text-accent",
        className,
      )}
    >
      <Icon size={iconSize} />
    </button>
  );
}

function ShowcasePromptCard({
  prompt,
  copied,
  onCopy
}: {
  prompt: string;
  copied: boolean;
  onCopy: () => void | Promise<void>;
}) {
  return (
    <div className="flex items-start gap-2 rounded-ctrl border border-ink-border bg-ink-bg/40 px-3 py-2">
      <p className="line-clamp-2 flex-1 text-[12px] leading-relaxed text-ink-sub" title={prompt}>
        {prompt}
      </p>
      <button
        type="button"
        onClick={() => void onCopy()}
        aria-label={copied ? "Prompt 已复制" : "复制 Prompt"}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-ctrl px-2 py-1 text-[11px] font-medium transition-colors",
          copied
            ? "bg-ok/15 text-ok"
            : "border border-ink-border text-ink-sub hover:border-ink-muted hover:text-ink-text",
        )}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
        {copied ? "已复制" : "复制 Prompt"}
      </button>
    </div>
  );
}

function ShowcaseThumbStrip({
  pairs,
  currentIndex,
  onSelectIndex,
  onZoom
}: {
  pairs: SourceShowcasePair[];
  currentIndex: number;
  onSelectIndex: (index: number) => void;
  onZoom: () => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="案例切换"
      className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:bg-ink-border [&::-webkit-scrollbar-thumb]:rounded-full"
    >
      {pairs.map((pair, index) => {
        const active = index === currentIndex;

        return (
          <div
            key={`${pair.after}-${index}`}
            className={cn(
              "relative shrink-0 overflow-hidden rounded-ctrl border-2 transition-all h-16 w-16 sm:h-20 sm:w-20",
              active
                ? "border-accent shadow-[0_0_0_2px_rgba(201,169,110,0.28)]"
                : "border-ink-border opacity-70 hover:opacity-100 hover:border-ink-muted",
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`查看示例 ${index + 1}：${pair.label ?? ""}`}
              onClick={() => onSelectIndex(index)}
              className="absolute inset-0 h-full w-full"
            >
              <img
                src={pair.after}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </button>
            {active ? (
              <button
                type="button"
                aria-label="放大查看当前示例"
                onClick={(event) => {
                  event.stopPropagation();
                  onZoom();
                }}
                className="focus-glow absolute right-0.5 top-0.5 z-10 inline-flex h-5 w-5 items-center justify-center rounded-chip bg-black/70 text-white backdrop-blur transition-colors hover:bg-black/85"
              >
                <Maximize2 size={11} />
              </button>
            ) : null}
            {pair.isPlaceholder ? (
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute rounded-chip bg-warn/85 px-1 py-px text-[9px] font-medium text-black",
                  active ? "left-0.5 top-0.5" : "right-0.5 top-0.5",
                )}
              >
                示例
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function ShowcaseNoReferenceStage({
  afterUrl,
  isPlaceholder,
  sliderClassName,
  onZoom,
  showArrows,
  currentIndex,
  total,
  onPrev,
  onNext
}: {
  afterUrl: string;
  isPlaceholder: boolean;
  sliderClassName?: string;
  onZoom: () => void;
  showArrows: boolean;
  currentIndex: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const aspectMatch = sliderClassName?.match(/aspect-\S+/);

  return (
    <div className="relative flex gap-2">
      <div
        className={cn(
          "flex w-[46%] shrink-0 flex-col items-center justify-center gap-3 rounded-card border border-dashed border-ink-border bg-ink-elevated/60 px-4 py-6 text-center",
          aspectMatch?.[0] ?? "aspect-square",
        )}
        aria-label="此场景无需参考图"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-ctrl border border-ink-border bg-ink-surface text-accent">
          <Sparkles size={20} strokeWidth={1.75} />
        </div>
        <div className="space-y-1">
          <p className="text-[13px] font-semibold leading-snug text-ink-text">文字描述 → AI 直接生成</p>
          <p className="text-[11px] leading-relaxed text-ink-sub">此场景无需上传参考图</p>
        </div>
      </div>

      <div className={cn("relative min-w-0 flex-1", sliderClassName)}>
        <img src={afterUrl} alt="AI 生成效果" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        {isPlaceholder ? (
          <span
            aria-label="占位示例图"
            className="pointer-events-none absolute right-2 top-2 rounded-chip bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur"
          >
            示例
          </span>
        ) : null}
        <button
          type="button"
          onClick={onZoom}
          aria-label="放大查看大图"
          className={cn(
            "focus-glow absolute z-10 inline-flex items-center gap-1 rounded-chip border border-ink-border bg-ink-modal/85 px-2 py-1 text-[11px] font-medium text-ink-text backdrop-blur shadow-overlay transition-colors",
            "hover:bg-ink-modal hover:text-accent",
            isPlaceholder ? "left-2 top-2" : "right-2 top-2",
          )}
        >
          <Maximize2 size={12} />
          放大
        </button>
        {showArrows ? (
          <>
            <ShowcaseArrowButton
              direction="prev"
              onClick={onPrev}
              ariaLabel="上一组示例"
              className="left-2 top-1/2 -translate-y-1/2"
            />
            <ShowcaseArrowButton
              direction="next"
              onClick={onNext}
              ariaLabel="下一组示例"
              className="right-2 top-1/2 -translate-y-1/2"
            />
            <div
              aria-live="polite"
              className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-chip bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur"
            >
              {currentIndex + 1} / {total}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function ShowcaseCompareStage({
  pair,
  pairs,
  currentIndex,
  hasMultiple,
  comparePosition,
  compareDragActive,
  compareStageRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onOpenPreview,
  onPrev,
  onNext,
  onSelectIndex,
  promptCopied,
  onCopyPrompt,
  onComparePositionChange,
  hideBeforePanel = false,
  sliderClassName = "aspect-square max-h-[60vh] rounded-3 overflow-hidden border border-ink-border"
}: {
  pair: SourceShowcasePair;
  pairs: SourceShowcasePair[];
  currentIndex: number;
  hasMultiple: boolean;
  comparePosition: number;
  compareDragActive: boolean;
  compareStageRef: React.RefObject<HTMLDivElement | null>;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel: () => void;
  onOpenPreview: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSelectIndex: (index: number) => void;
  promptCopied: boolean;
  onCopyPrompt: () => void | Promise<void>;
  onComparePositionChange: (value: number) => void;
  hideBeforePanel?: boolean;
  sliderClassName?: string;
}) {
  return (
    <div className="space-y-3">
      {hideBeforePanel ? (
        <ShowcaseNoReferenceStage
          afterUrl={pair.after}
          isPlaceholder={pair.isPlaceholder}
          sliderClassName={sliderClassName}
          onZoom={onOpenPreview}
          showArrows={hasMultiple}
          currentIndex={currentIndex}
          total={pairs.length}
          onPrev={onPrev}
          onNext={onNext}
        />
      ) : (
        <div className="relative">
          <div
            ref={compareStageRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onLostPointerCapture={onPointerCancel}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                onComparePositionChange(clampNumber(comparePosition - 2, 0, 100));
                return;
              }

              if (event.key === "ArrowRight") {
                event.preventDefault();
                onComparePositionChange(clampNumber(comparePosition + 2, 0, 100));
              }
            }}
            tabIndex={0}
            role="slider"
            aria-label="原图与生成结果对比，可拖动滑块查看"
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(comparePosition)}
            className={cn(
              "focus-glow relative w-full cursor-ew-resize select-none bg-black/30",
              sliderClassName,
              compareDragActive && "shadow-glow",
            )}
          >
            <img src={pair.before} alt="原图" className="h-full w-full object-cover" />
            <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 0 0 ${comparePosition}%)` }}>
              <img src={pair.after} alt="AI 生成" className="h-full w-full object-cover" />
            </div>
            <div className="pointer-events-none absolute inset-y-0 z-10" style={{ left: `${comparePosition}%` }}>
              <div className="relative h-full">
                <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#f59e0b]" />
                <div className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#f59e0b] bg-white/95 shadow-[0_4px_12px_rgba(0,0,0,0.35)] backdrop-blur">
                  <span
                    aria-hidden="true"
                    className="h-0 w-0 border-b-[5px] border-r-[6px] border-t-[5px] border-b-transparent border-r-[#f59e0b] border-t-transparent"
                  />
                  <span className="w-1" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    className="h-0 w-0 border-b-[5px] border-l-[6px] border-t-[5px] border-b-transparent border-l-[#f59e0b] border-t-transparent"
                  />
                </div>
              </div>
            </div>
            {pair.isPlaceholder ? (
              <span
                aria-label="占位示例图"
                className="pointer-events-none absolute right-2 top-2 rounded-chip bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur"
              >
                示例
              </span>
            ) : null}
            <button
              type="button"
              onClick={onOpenPreview}
              onPointerDown={(event) => event.stopPropagation()}
              aria-label="放大查看大图"
              className={cn(
                "focus-glow absolute z-10 inline-flex items-center gap-1 rounded-chip border border-ink-border bg-ink-modal/85 px-2 py-1 text-[11px] font-medium text-ink-text backdrop-blur shadow-overlay transition-colors",
                "hover:bg-ink-modal hover:text-accent",
                pair.isPlaceholder ? "left-2 top-2" : "right-2 top-2",
              )}
            >
              <Maximize2 size={12} />
              放大
            </button>
            {hasMultiple ? (
              <>
                <ShowcaseArrowButton
                  direction="prev"
                  onClick={onPrev}
                  ariaLabel="上一组示例"
                  className="left-2 top-1/2 -translate-y-1/2"
                />
                <ShowcaseArrowButton
                  direction="next"
                  onClick={onNext}
                  ariaLabel="下一组示例"
                  className="right-2 top-1/2 -translate-y-1/2"
                />
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-chip bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur"
                >
                  {currentIndex + 1} / {pairs.length}
                </div>
              </>
            ) : null}
          </div>
          <label htmlFor="showcase-compare-slider" className="sr-only">
            效果示例对比滑块
          </label>
          <input
            id="showcase-compare-slider"
            type="range"
            min={0}
            max={100}
            value={comparePosition}
            onChange={(event) => onComparePositionChange(Number(event.target.value))}
            className="sr-only"
          />
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-ink-text">{pair.label}</p>
      </div>

      {pair.prompt ? (
        <ShowcasePromptCard prompt={pair.prompt} copied={promptCopied} onCopy={onCopyPrompt} />
      ) : null}

      {hasMultiple ? (
        <ShowcaseThumbStrip
          pairs={pairs}
          currentIndex={currentIndex}
          onSelectIndex={onSelectIndex}
          onZoom={onOpenPreview}
        />
      ) : null}
    </div>
  );
}

function FieldSection({
  title,
  hint,
  children
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[12px] font-medium text-ink-sub">
          {title}
        </h3>
        {hint ? <span className="text-[10.5px] text-ink-muted">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

function getResultGridClassName(count: number) {
  if (count === 1) {
    return "grid grid-cols-1 max-w-[640px] mx-auto";
  }

  if (count === 2) {
    return "grid grid-cols-2 gap-3";
  }

  if (count === 3) {
    return "grid grid-cols-2 grid-rows-2 gap-3";
  }

  return "grid grid-cols-2 gap-3";
}

function getResultGridItemClassName(count: number, index: number) {
  return count === 3 && index === 0 ? "row-span-2" : "";
}

function formatHistoryRelativeTime(timestamp: number) {
  const diff = Date.now() - timestamp;

  if (diff < 60_000) {
    return "刚刚";
  }

  if (diff < 3_600_000) {
    return `${Math.floor(diff / 60_000)}m`;
  }

  if (diff < 86_400_000) {
    return `${Math.floor(diff / 3_600_000)}h`;
  }

  return `${Math.floor(diff / 86_400_000)}d`;
}

function formatPromptTemplateLastUsed(timestamp: number) {
  const diff = Date.now() - timestamp;

  if (diff < 60_000) {
    return "刚刚";
  }

  if (diff < 3_600_000) {
    return `${Math.floor(diff / 60_000)} 分钟前`;
  }

  if (diff < 86_400_000) {
    return `${Math.floor(diff / 3_600_000)} 小时前`;
  }

  return `${Math.floor(diff / 86_400_000)} 天前`;
}

async function downloadImageUrl(imageUrl: string, filename: string) {
  const response = await fetch(imageUrl);

  if (!response.ok) {
    throw new Error("下载图片失败。");
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}

async function copyTextToClipboard(value: string) {
  await navigator.clipboard.writeText(value);
}

function SaveTemplateModal({
  open,
  sceneId,
  sceneName,
  prompt,
  params,
  onClose,
  onSaved
}: {
  open: boolean;
  sceneId: string;
  sceneName: string;
  prompt: string;
  params: GenerationParams;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [bindScene, setBindScene] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName("");
    setTags("");
    setBindScene(true);
    setErrorMessage(null);
    setSubmitting(false);
  }, [open]);

  if (!open) {
    return null;
  }

  async function handleSave() {
    const finalName = name.trim();
    if (!finalName) {
      setErrorMessage("请先填写模板名称。");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      await createPromptTemplate({
        name: finalName,
        sceneId: bindScene ? sceneId : null,
        prompt,
        params,
        tags: tags
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 20)
      });
      onSaved();
      onClose();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-bg/80 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md space-y-5 rounded-[28px] border border-ink-border bg-ink-modal p-6 shadow-overlay">
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="absolute right-3 top-3 rounded-ctrl p-1.5 text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text"
        >
          <X size={16} />
        </button>

        <header className="space-y-1.5 pr-8">
          <div className="flex items-center gap-2 text-accent">
            <Bookmark size={18} />
            <h2 className="text-base font-semibold text-ink-text">保存到我的提示词库</h2>
          </div>
          <p className="text-[13px] text-ink-sub">把当前提示词和参数保存为模板，下次一键应用。</p>
        </header>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-ink-text">名称</label>
            <input
              type="text"
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如：高奢手包白底主图"
              className="h-10 w-full rounded-ctrl border border-ink-border bg-ink-bg px-3 text-sm text-ink-text placeholder:text-ink-muted focus-glow"
            />
            <p className="text-xs text-ink-sub">最多 80 字符</p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-ink-text">标签</label>
            <input
              type="text"
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="例如：白底, 高奢, 主图"
              className="h-10 w-full rounded-ctrl border border-ink-border bg-ink-bg px-3 text-sm text-ink-text placeholder:text-ink-muted focus-glow"
            />
            <p className="text-xs text-ink-sub">逗号分隔，最多 20 个（可选）</p>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-ctrl border border-ink-border bg-ink-bg p-3 transition-colors hover:border-ink-muted">
            <input
              type="checkbox"
              checked={bindScene}
              onChange={(event) => setBindScene(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[rgb(var(--color-accent))]"
            />
            <div className="flex-1">
              <span className="block text-[13px] font-medium text-ink-text">绑定当前场景「{sceneName}」</span>
              <span className="mt-0.5 block text-[12px] text-ink-muted">
                取消勾选则保存为跨场景模板，所有场景都能调用。
              </span>
            </div>
          </label>

          {errorMessage ? (
            <p className="text-[12px] text-err" role="alert">
              {errorMessage}
            </p>
          ) : null}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-ink-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-ctrl px-4 text-[13px] text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={submitting}
            className={cn(
              "h-9 rounded-ctrl bg-accent px-5 text-sm font-medium text-ink-bg transition-opacity",
              submitting && "cursor-not-allowed opacity-50",
            )}
          >
            {submitting ? "保存中..." : "保存"}
          </button>
        </footer>
      </div>
    </div>
  );
}

function ConfigPromptModal({
  open,
  contextHint,
  onClose,
  onSaved
}: {
  open: boolean;
  contextHint?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const titleId = useId();
  const location = useLocation();
  const apiKey = useSettingsStore((state) => state.apiKey);
  const model = useSettingsStore((state) => state.model);
  const setApiBaseUrl = useSettingsStore((state) => state.setApiBaseUrl);
  const setApiKey = useSettingsStore((state) => state.setApiKey);
  const setModel = useSettingsStore((state) => state.setModel);

  const [nextApiKey, setNextApiKey] = useState(apiKey);
  const [nextModel, setNextModel] = useState(model);
  const [showPlaintextKey, setShowPlaintextKey] = useState(false);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setNextApiKey(apiKey);
    setNextModel(model);
    setShowPlaintextKey(false);

    const previouslyFocusedElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusFrame = window.requestAnimationFrame(() => {
      if (firstInputRef.current) {
        firstInputRef.current.focus({ preventScroll: true });
        return;
      }

      closeButtonRef.current?.focus({ preventScroll: true });
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const container = modalRef.current;

      if (!container) {
        return;
      }

      const focusableElements = getFocusableElements(container);

      if (focusableElements.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (activeElement === firstElement || !container.contains(activeElement)) {
          event.preventDefault();
          lastElement?.focus({ preventScroll: true });
        }

        return;
      }

      if (activeElement === lastElement || !container.contains(activeElement)) {
        event.preventDefault();
        firstElement?.focus({ preventScroll: true });
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocusedElement?.isConnected) {
        window.requestAnimationFrame(() => {
          previouslyFocusedElement.focus({ preventScroll: true });
        });
      }
    };
  }, [apiKey, model, open]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const canSave = nextApiKey.trim().length > 0;

  function handleSave() {
    if (!canSave) {
      return;
    }

    setApiBaseUrl(fixedApiBaseUrl);
    setApiKey(nextApiKey.trim());
    setModel(nextModel);
    onSaved();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-bg/80 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        className="relative w-full max-w-md space-y-5 rounded-[28px] border border-ink-border bg-ink-modal p-6 shadow-overlay"
        tabIndex={-1}
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="absolute right-3 top-3 rounded-ctrl p-1.5 text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text"
        >
          <X size={16} />
        </button>

        <header className="space-y-1.5 pr-8">
          <div className="flex items-center gap-2 text-accent">
            <Lock size={18} />
            <h2 id={titleId} className="text-base font-semibold text-ink-text">
              配置 API 后开始创作
            </h2>
          </div>
          <p className="text-[13px] text-ink-sub">
            {contextHint ?? "AI生图工作台是纯前端工具，需要你的 OpenAI 兼容 API Key 才能调用生图。"}
          </p>
          <p className="text-[12px] text-ink-muted">
            API 端点已固定为 <span className="font-mono">{fixedApiBaseUrl}</span>
          </p>
        </header>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-ink-text">API Key</label>
            <div className="relative">
              <input
                ref={firstInputRef}
                type={showPlaintextKey ? "text" : "password"}
                spellCheck={false}
                autoComplete="off"
                value={nextApiKey}
                onChange={(event) => setNextApiKey(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && canSave) {
                    event.preventDefault();
                    handleSave();
                  }
                }}
                placeholder="sk-..."
                className="h-10 w-full rounded-ctrl border border-ink-border bg-ink-bg pl-3 pr-10 font-mono text-sm text-ink-text placeholder:text-ink-muted focus-glow"
              />
              <button
                type="button"
                onClick={() => setShowPlaintextKey((current) => !current)}
                aria-label={showPlaintextKey ? "隐藏 API Key" : "显示 API Key"}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-ctrl p-1.5 text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text"
              >
                {showPlaintextKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="text-xs text-ink-sub">仅保存在浏览器本地，不会上传</p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-ink-text">模型</label>
            <div className="grid grid-cols-2 gap-2">
              {modelOptions.map((option) => {
                const active = nextModel === option;

                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setNextModel(option)}
                    aria-pressed={active}
                    className={cn(
                      "h-10 rounded-ctrl border text-sm font-mono transition-colors",
                      active
                        ? "border-transparent bg-[linear-gradient(135deg,#e6c17e,#c9a96e)] text-white"
                        : "border-ink-border bg-ink-bg text-ink-text hover:border-ink-muted",
                    )}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-ink-sub">二选一：gpt-image-2 / gpt-image-1.5</p>
          </div>
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-ink-border pt-4">
          <Link
            to="/settings"
            state={{ from: `${location.pathname}${location.search}${location.hash}` }}
            className="text-[12px] text-ink-muted underline-offset-4 hover:text-ink-sub hover:underline"
          >
            完整设置 →
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-ctrl px-4 text-[13px] text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className={cn(
                "h-9 rounded-ctrl bg-[linear-gradient(135deg,#e6c17e,#c9a96e)] px-5 text-sm font-medium text-white transition-opacity",
                !canSave && "cursor-not-allowed opacity-50",
              )}
            >
              保存并生成
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

function ShowcasePreviewModal({
  open,
  sceneName,
  pairs,
  currentIndex,
  onSelectIndex,
  onPrev,
  onNext,
  onClose,
  hideBeforePanel = false,
  forceSingleBeforeImage = false
}: {
  open: boolean;
  sceneName: string;
  pairs: SourceShowcasePair[];
  currentIndex: number;
  onSelectIndex: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  hideBeforePanel?: boolean;
  forceSingleBeforeImage?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onPrevRef = useRef(onPrev);
  const onNextRef = useRef(onNext);

  useEffect(() => {
    onCloseRef.current = onClose;
    onPrevRef.current = onPrev;
    onNextRef.current = onNext;
  }, [onClose, onNext, onPrev]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previouslyFocusedElement =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusFrame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onPrevRef.current();
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        onNextRef.current();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const container = modalRef.current;

      if (!container) {
        return;
      }

      const focusableElements = getFocusableElements(container);

      if (focusableElements.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (activeElement === firstElement || !container.contains(activeElement)) {
          event.preventDefault();
          lastElement?.focus({ preventScroll: true });
        }

        return;
      }

      if (activeElement === lastElement || !container.contains(activeElement)) {
        event.preventDefault();
        firstElement?.focus({ preventScroll: true });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocusedElement?.isConnected) {
        window.requestAnimationFrame(() => {
          previouslyFocusedElement.focus({ preventScroll: true });
        });
      }
    };
  }, [open]);

  if (!open || pairs.length === 0 || typeof document === "undefined") {
    return null;
  }

  const pair = pairs[currentIndex] ?? pairs[0];
  const hasMultiple = pairs.length > 1;
  const beforeImages = forceSingleBeforeImage ? [getShowcasePrimaryBeforeImage(pair)] : getShowcaseBeforeImages(pair);

  async function handleCopyPrompt() {
    if (!pair.prompt) {
      return;
    }

    try {
      await copyTextToClipboard(pair.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function PreviewImageFigure({
    src,
    caption
  }: {
    src: string;
    caption: string;
  }) {
    const [imageError, setImageError] = useState(false);

    useEffect(() => {
      setImageError(false);
    }, [src]);

    return (
      <figure className="relative flex min-h-0 flex-col items-center justify-center gap-2">
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-card border border-ink-border bg-ink-bg">
          {imageError ? (
            <div
              role="img"
              aria-label={`${caption}：图片加载失败`}
              className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-ink-muted"
            >
              <ImageOff size={36} strokeWidth={1.5} aria-hidden="true" />
              <span className="text-[12px]">图片加载失败</span>
            </div>
          ) : (
            <img
              src={src}
              alt={caption}
              loading="eager"
              decoding="async"
              onError={() => setImageError(true)}
              onLoad={() => setImageError(false)}
              className="max-h-[60vh] max-w-full object-contain"
            />
          )}
        </div>
        <figcaption className="text-[12px] text-ink-sub">{caption}</figcaption>
      </figure>
    );
  }

  function PreviewBeforeThumb({
    src,
    index,
    total
  }: {
    src: string;
    index: number;
    total: number;
  }) {
    const [imageError, setImageError] = useState(false);

    useEffect(() => {
      setImageError(false);
    }, [src]);

    return (
      <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-ctrl bg-ink-elevated">
        {imageError ? (
          <div
            role="img"
            aria-label={`商家参考图 ${index + 1}：图片加载失败`}
            className="flex flex-col items-center justify-center gap-1.5 px-3 py-6 text-ink-muted"
          >
            <ImageOff size={24} strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[11px]">加载失败</span>
          </div>
        ) : (
          <img
            src={src}
            alt={`商家参考图 ${index + 1}/${total}`}
            loading="eager"
            decoding="async"
            onError={() => setImageError(true)}
            className="h-full max-h-[28vh] w-full object-contain"
          />
        )}
      </div>
    );
  }

  function PreviewBeforePanel({ currentPair }: { currentPair: SourceShowcasePair }) {
    const images = forceSingleBeforeImage ? [getShowcasePrimaryBeforeImage(currentPair)] : getShowcaseBeforeImages(currentPair);

    return images.length === 1 ? (
      <PreviewImageFigure src={images[0] ?? currentPair.before} caption="商家原始图" />
    ) : (
      <figure className="relative flex min-h-0 flex-col items-center justify-center gap-2">
        <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-2 gap-2 overflow-hidden rounded-card border border-ink-border bg-ink-bg p-2">
          {images.map((image, index) => (
            <PreviewBeforeThumb key={`${image}-${index}`} src={image} index={index} total={images.length} />
          ))}
        </div>
        <figcaption className="text-[12px] text-ink-sub">商家参考图 · {images.length} 张</figcaption>
      </figure>
    );
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={modalRef}
        className="relative flex max-h-[90vh] w-[90vw] max-w-[1200px] flex-col overflow-hidden rounded-card-lg border border-ink-border bg-ink-modal shadow-overlay"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${sceneName} 大图查看`}
        tabIndex={-1}
      >
        <header className="flex items-center justify-between gap-3 border-b border-ink-border px-5 py-3">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate text-[13px] text-ink-muted">{sceneName}</p>
            <h3 className="truncate text-[15px] font-semibold text-ink-text">{pair.label}</h3>
          </div>
          <div className="flex items-center gap-2">
            {hasMultiple ? (
              <span className="rounded-full border border-ink-border bg-ink-bg/60 px-2 py-0.5 text-[11px] text-ink-sub">
                {currentIndex + 1} / {pairs.length}
              </span>
            ) : null}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="关闭大图"
              className="focus-glow inline-flex h-8 w-8 items-center justify-center rounded-ctrl border border-ink-border bg-ink-bg/70 text-ink-text backdrop-blur-sm transition-colors hover:border-ink-muted"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-ink-bg/60 p-4 sm:p-6">
          {hideBeforePanel ? (
            <div className="flex h-full w-full max-w-2xl items-center justify-center">
              <figure className="relative flex min-h-0 flex-col items-center justify-center gap-2">
                <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[24px] border border-ink-border bg-ink-bg">
                  <img
                    src={pair.after}
                    alt="AI 生成效果"
                    loading="eager"
                    decoding="async"
                    className="max-h-[60vh] max-w-full object-contain"
                  />
                </div>
                <figcaption className="text-[12px] text-ink-sub">AI 生成效果</figcaption>
              </figure>
            </div>
          ) : (
            <div className="grid h-full w-full max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
              <PreviewBeforePanel currentPair={pair} />
              <PreviewImageFigure src={pair.after} caption="AI 生成效果" />
            </div>
          )}

          {hasMultiple ? (
            <>
              <button
                type="button"
                onClick={onPrev}
                aria-label="上一组"
                className="focus-glow absolute left-3 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-ink-border bg-ink-modal/85 text-ink-text shadow-overlay backdrop-blur transition-colors hover:bg-ink-modal hover:text-accent"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="下一组"
                className="focus-glow absolute right-3 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-ink-border bg-ink-modal/85 text-ink-text shadow-overlay backdrop-blur transition-colors hover:bg-ink-modal hover:text-accent"
              >
                <ChevronRight size={20} />
              </button>
            </>
          ) : null}
        </div>

        <footer className="space-y-3 border-t border-ink-border bg-ink-modal px-5 py-3">
          {pair.prompt ? (
            <div className="flex items-start gap-2 rounded-ctrl border border-ink-border bg-ink-bg/40 px-3 py-2">
              <p className="line-clamp-2 flex-1 text-[12px] leading-relaxed text-ink-sub" title={pair.prompt}>
                {pair.prompt}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                aria-label={copied ? "Prompt 已复制" : "复制 Prompt"}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-ctrl px-2 py-1 text-[11px] font-medium transition-colors",
                  copied
                    ? "bg-ok/15 text-ok"
                    : "border border-ink-border text-ink-sub hover:border-ink-muted hover:text-ink-text",
                )}
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? "已复制" : "复制 Prompt"}
              </button>
            </div>
          ) : null}

          {hasMultiple ? (
            <div
              role="tablist"
              aria-label="案例切换"
              className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-ink-border"
            >
              {pairs.map((item, index) => {
                const active = index === currentIndex;

                return (
                  <button
                    key={`${item.after}-${index}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`查看示例 ${index + 1}：${item.label}`}
                    onClick={() => onSelectIndex(index)}
                    className={cn(
                      "relative h-14 w-14 shrink-0 overflow-hidden rounded-ctrl border-2 transition-all sm:h-16 sm:w-16",
                      active
                        ? "border-accent shadow-[0_0_0_2px_rgba(201,169,110,0.28)]"
                        : "border-ink-border opacity-70 hover:border-ink-muted hover:opacity-100",
                    )}
                  >
                    <img
                      src={item.after}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    {item.isPlaceholder ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "pointer-events-none absolute rounded-chip bg-warn/85 px-1 py-px text-[9px] font-medium text-black",
                          active ? "left-0.5 top-0.5" : "right-0.5 top-0.5",
                        )}
                      >
                        示例
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

export function GeneratorPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { sceneId } = useParams();
  const scene = getSceneById(sceneId);

  const apiBaseUrl = useSettingsStore((state) => state.apiBaseUrl);
  const apiKey = useSettingsStore((state) => state.apiKey);
  const model = useSettingsStore((state) => state.model);
  const defaultGeneration = useSettingsStore((state) => state.defaultGeneration);
  const hasValidConfig = useSettingsStore((state) => state.hasValidConfig());

  const [prompt, setPrompt] = useState(scene?.defaultPrompt ?? "");
  const [selectedPresets, setSelectedPresets] = useState<string[]>([]);
  const [size, setSize] = useState(defaultGeneration.size);
  const [quality, setQuality] = useState<QualityValue>(defaultGeneration.quality);
  const [count, setCount] = useState<CountValue>(defaultGeneration.n);
  const [mode, setMode] = useState<"default" | "whiteBackground">(defaultGeneration.mode);
  const [referenceUrlsText, setReferenceUrlsText] = useState("");
  const [referenceUrlInput, setReferenceUrlInput] = useState("");
  const [referenceDragActive, setReferenceDragActive] = useState(false);
  const [uploadedReferenceImages, setUploadedReferenceImages] = useState<string[]>([]);
  const [promptPickerOpen, setPromptPickerOpen] = useState(false);
  const [promptPickerQuery, setPromptPickerQuery] = useState("");
  const [promptPickerScope, setPromptPickerScope] = useState<"currentScene" | "all">("currentScene");
  const [activeResultIndex, setActiveResultIndex] = useState(0);
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [comparePosition, setComparePosition] = useState(50);
  const [compareDragActive, setCompareDragActive] = useState(false);
  const [pendingHistoryBatchCreatedAt, setPendingHistoryBatchCreatedAt] = useState<number | null>(null);
  const [pendingHistoryResultIndex, setPendingHistoryResultIndex] = useState<number | null>(null);
  const [pendingHistoryRecordId, setPendingHistoryRecordId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showShowcasePreview, setShowShowcasePreview] = useState(false);
  const [showcasePromptCopied, setShowcasePromptCopied] = useState(false);
  const [historyCollapsed, setHistoryCollapsed] = useState(false);
  const [previewRecord, setPreviewRecord] = useState<GenerationRecord | null>(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [lastGenerated, setLastGenerated] = useState<GenerationRecord[]>([]);
  const [rewritingPrompt, setRewritingPrompt] = useState(false);
  const [rewriteModel, setRewriteModel] = useState<(typeof rewriteModelOptions)[number]["value"]>(
    rewriteModelOptions[0].value,
  );
  const compareStageRef = useRef<HTMLDivElement | null>(null);
  const pendingResultFocusRef = useRef<number | null>(null);
  const generationProgressTimerRef = useRef<number | null>(null);
  const referenceFileInputRef = useRef<HTMLInputElement | null>(null);

  const templates = useLiveQueryState<PromptTemplateRecord[]>(
    async () => {
      if (!scene) {
        return [];
      }

      const all = await db.userPrompts.orderBy("lastUsedAt").reverse().toArray();
      return all.filter(
        (entry) => entry.sceneId === null || entry.sceneId === scene.id,
      );
    },
    [scene?.id],
    [],
  );

  const recentHistory = useLiveQueryState<GenerationRecord[]>(
    async () => {
      if (!scene) {
        return [];
      }

      const records = await db.generations.where("sceneId").equals(scene.id).toArray();
      return records.sort((left, right) => right.createdAt - left.createdAt);
    },
    [scene?.id],
    [],
  );

  useEffect(() => {
    if (!scene) {
      return;
    }

    setPrompt(scene.defaultPrompt);
    setSelectedPresets([]);
    setSize(defaultGeneration.size);
    setQuality(defaultGeneration.quality);
    setCount(defaultGeneration.n);
    setMode(defaultGeneration.mode);
    setReferenceUrlsText("");
    setReferenceUrlInput("");
    setReferenceDragActive(false);
    setPromptPickerOpen(false);
    setPromptPickerQuery("");
    setPromptPickerScope("currentScene");
    setUploadedReferenceImages([]);
    setShowcaseIndex(0);
    setComparePosition(50);
    setShowShowcasePreview(false);
    setShowcasePromptCopied(false);
    setPendingHistoryBatchCreatedAt(null);
    setPendingHistoryResultIndex(null);
    setPendingHistoryRecordId(null);
    setStatusMessage(null);
    setErrorMessage(null);
    setGenerationProgress(0);
    setShowConfigModal(false);
    setPreviewRecord(null);
    setLastGenerated([]);
    setRewritingPrompt(false);
    setRewriteModel(rewriteModelOptions[0].value);
  }, [scene]);

  useEffect(() => {
    if (!scene) {
      return;
    }

    const draft = takeGeneratorDraft();
    if (!draft || draft.sceneId !== scene.id) {
      return;
    }

    applyEditorState(draft.prompt, draft.params);
    setPendingHistoryBatchCreatedAt(draft.historyBatchCreatedAt ?? null);
    setPendingHistoryResultIndex(draft.historyResultIndex ?? null);
    setPendingHistoryRecordId(draft.historyRecordId ?? null);
  }, [scene]);

  const manualReferenceUrls = useMemo(
    () =>
      referenceUrlsText
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean),
    [referenceUrlsText],
  );

  const referenceUrls = useMemo(
    () => [...manualReferenceUrls, ...uploadedReferenceImages],
    [manualReferenceUrls, uploadedReferenceImages],
  );

  const referencePreviewItems = useMemo<ReferencePreviewItem[]>(
    () => [
      ...manualReferenceUrls.map((src, index) => ({
        id: `url-${index}-${src.slice(0, 24)}`,
        src,
        source: "url" as const,
        removeIndex: index,
        label: buildReferencePreviewLabel(src, index, "url")
      })),
      ...uploadedReferenceImages.map((src, index) => ({
        id: `upload-${index}`,
        src,
        source: "upload" as const,
        removeIndex: index,
        label: buildReferencePreviewLabel(src, index, "upload")
      }))
    ],
    [manualReferenceUrls, uploadedReferenceImages],
  );
  const filteredPromptTemplates = useMemo(() => {
    const baseTemplates =
      promptPickerScope === "currentScene"
        ? templates.filter((entry) => entry.sceneId === null || entry.sceneId === scene?.id)
        : templates;
    const query = promptPickerQuery.trim().toLowerCase();

    if (!query) {
      return baseTemplates;
    }

    return baseTemplates.filter((entry) => {
      const haystack = [entry.name, entry.prompt, ...entry.tags]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [promptPickerQuery, promptPickerScope, scene?.id, templates]);

  const params = useMemo<GenerationParams>(
    () => ({
      size,
      quality,
      n: count,
      mode,
      selectedPresets,
      referenceImageUrls: referenceUrls
    }),
    [size, quality, count, mode, selectedPresets, referenceUrls],
  );

  const historyBatches = useMemo(() => buildHistoryBatches(recentHistory), [recentHistory]);
  const resultsToShow = lastGenerated;
  const activeBatchCreatedAt = lastGenerated[0]?.createdAt ?? null;
  const showcaseScene = scene ? sourceShowcaseBySceneId[scene.id] ?? null : null;
  const showcasePairs = showcaseScene?.pairs ?? [];
  const hasMultipleShowcasePairs = showcasePairs.length > 1;
  const safeShowcaseIndex =
    showcasePairs.length === 0 ? 0 : Math.min(showcaseIndex, showcasePairs.length - 1);
  const currentShowcasePair = showcasePairs[safeShowcaseIndex] ?? null;
  const showcaseUsesCaseGrid = scene ? showcaseCaseGridSceneIds.has(scene.id) : false;
  const hasPromptOrPreset = prompt.trim().length > 0 || selectedPresets.length > 0;
  const hasReferenceContent = referenceUrls.length > 0;
  const hasReferenceOnlySubmission = Boolean(scene?.allowReferenceOnly && hasReferenceContent);
  const meetsReferenceRequirement = !scene?.requiresReferenceImageToGenerate || hasReferenceContent;
  const hasSubmissionContent = hasPromptOrPreset || hasReferenceContent;
  const canSubmit = (hasPromptOrPreset || hasReferenceOnlySubmission) && meetsReferenceRequirement && !busy;
  const highlightGenerateButton = hasSubmissionContent && !busy;
  const canSavePrompt = prompt.trim().length > 0;
  const stageState = busy
    ? "loading"
    : resultsToShow.length > 0
      ? "result"
      : errorMessage
        ? "error"
        : "idle";
  const canInteractShowcaseCompare =
    stageState === "idle" && Boolean(currentShowcasePair) && !showcaseUsesCaseGrid;

  useEffect(() => {
    return () => {
      if (generationProgressTimerRef.current !== null) {
        window.clearInterval(generationProgressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const preferredIndex = pendingResultFocusRef.current;

    setActiveResultIndex(preferredIndex ?? 0);
    setComparePosition(50);
    pendingResultFocusRef.current = null;
  }, [activeBatchCreatedAt]);

  useEffect(() => {
    if (pendingHistoryBatchCreatedAt === null) {
      return;
    }

    const matchedBatch = historyBatches.find((batch) => batch.createdAt === pendingHistoryBatchCreatedAt);

    if (!matchedBatch) {
      return;
    }

    let preferredIndex = 0;

    if (pendingHistoryRecordId !== null) {
      const matchedRecordIndex = matchedBatch.records.findIndex(
        (record) => record.id === pendingHistoryRecordId,
      );

      if (matchedRecordIndex >= 0) {
        preferredIndex = matchedRecordIndex;
      } else if (pendingHistoryResultIndex !== null) {
        preferredIndex = clampNumber(pendingHistoryResultIndex, 0, matchedBatch.records.length - 1);
      }
    } else if (pendingHistoryResultIndex !== null) {
      preferredIndex = clampNumber(pendingHistoryResultIndex, 0, matchedBatch.records.length - 1);
    }

    pendingResultFocusRef.current = preferredIndex;
    setLastGenerated(matchedBatch.records);
    setPendingHistoryBatchCreatedAt(null);
    setPendingHistoryResultIndex(null);
    setPendingHistoryRecordId(null);
  }, [
    historyBatches,
    pendingHistoryBatchCreatedAt,
    pendingHistoryResultIndex,
    pendingHistoryRecordId
  ]);

  if (!scene) {
    return (
      <div className="px-6 py-8 md:px-10">
        <p className="text-sm text-err">未找到对应场景配置。</p>
      </div>
    );
  }

  const currentScene = scene;
  const EmptyStateIcon = currentScene.icon;

  function applyEditorState(nextPrompt: string, nextParams: GenerationParams) {
    const { manualUrls, uploadedDataUrls } = splitReferenceEntries(nextParams.referenceImageUrls);

    setPrompt(nextPrompt);
    setSelectedPresets(nextParams.selectedPresets);
    setSize(normalizeSize(nextParams.size, defaultGeneration.size));
    setQuality(normalizeQuality(nextParams.quality, defaultGeneration.quality));
    setCount(normalizeCount(nextParams.n, defaultGeneration.n));
    setMode(nextParams.mode);
    setReferenceUrlsText(manualUrls.join("\n"));
    setUploadedReferenceImages(uploadedDataUrls);
  }

  function togglePreset(preset: string) {
    setSelectedPresets((current) =>
      current.includes(preset)
        ? current.filter((item) => item !== preset)
        : [...current, preset],
    );
  }

  async function handleApplyTemplate(template: PromptTemplateRecord) {
    applyEditorState(template.prompt, template.params);
    setStatusMessage(`已应用模板「${template.name}」`);
    setErrorMessage(null);

    if (typeof template.id === "number") {
      await markPromptTemplateUsed(template.id);
    }
  }

  async function appendReferenceFiles(files: File[]) {
    if (files.length === 0) {
      return;
    }

    try {
      const uploadedImages = await Promise.all(files.map((file) => readFileAsDataUrl(file)));
      const availableSlots = Math.max(0, maxReferenceImages - referencePreviewItems.length);

      if (availableSlots === 0) {
        setErrorMessage(`参考图最多 ${maxReferenceImages} 张，请先删除一张。`);
        setStatusMessage(null);
        return;
      }

      const nextImages = uploadedImages.slice(0, availableSlots);

      setUploadedReferenceImages((current) => Array.from(new Set([...current, ...nextImages])));
      setStatusMessage(
        nextImages.length < uploadedImages.length
          ? `已添加 ${nextImages.length} 张本地参考图，超出 ${maxReferenceImages} 张的部分已忽略。`
          : `已添加 ${nextImages.length} 张本地参考图。`,
      );
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "上传参考图失败");
      setStatusMessage(null);
    }
  }

  async function handleReferenceFilesChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);

    await appendReferenceFiles(files);
    input.value = "";
  }

  function handleRemoveReferenceItem(item: ReferencePreviewItem) {
    if (item.source === "url") {
      setReferenceUrlsText(
        manualReferenceUrls
          .filter((_, index) => index !== item.removeIndex)
          .join("\n"),
      );
      return;
    }

    setUploadedReferenceImages((current) =>
      current.filter((_, index) => index !== item.removeIndex),
    );
  }

  function handleAddReferenceUrl() {
    const nextUrl = referenceUrlInput.trim();

    if (!nextUrl) {
      return;
    }

    if (!nextUrl.startsWith("http://") && !nextUrl.startsWith("https://")) {
      setErrorMessage("参考图 URL 必须以 http:// 或 https:// 开头");
      setStatusMessage(null);
      return;
    }

    if (referenceUrls.includes(nextUrl)) {
      setReferenceUrlInput("");
      setStatusMessage("该参考图已经存在。");
      setErrorMessage(null);
      return;
    }

    if (referenceUrls.length >= maxReferenceImages) {
      setErrorMessage(`参考图最多 ${maxReferenceImages} 张，请先删除一张`);
      setStatusMessage(null);
      return;
    }

    setReferenceUrlsText((current) => (current.trim() ? `${current}\n${nextUrl}` : nextUrl));
    setReferenceUrlInput("");
    setStatusMessage("已加入参考图，调整提示词后再次点击生成");
    setErrorMessage(null);
  }

  function handleLoadHistoryBatch(batch: HistoryBatch) {
    applyEditorState(batch.lead.prompt, batch.lead.params);
    setLastGenerated(batch.records);
    setStatusMessage(
      `已载入 ${new Date(batch.createdAt).toLocaleString("zh-CN")} 的 ${batch.records.length} 张历史作品。`,
    );
    setErrorMessage(null);
  }

  async function handleDownloadRecord(record: GenerationRecord, index: number) {
    if (!record.imageUrl) {
      setErrorMessage("当前结果没有可下载的图片地址。");
      return;
    }

    try {
      await downloadImageUrl(record.imageUrl, `tutujin-${currentScene.id}-${Date.now()}-${index + 1}.png`);
      setStatusMessage("图片已开始下载。");
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "下载失败");
      setStatusMessage(null);
    }
  }

  function handleContinueEditingFromImage(imageUrl: string) {
    if (!imageUrl.startsWith("http://") && !imageUrl.startsWith("https://") && !isInlineImageDataUrl(imageUrl)) {
      setErrorMessage("参考图 URL 必须以 http:// 或 https:// 开头");
      setStatusMessage(null);
      return;
    }

    if (referenceUrls.includes(imageUrl)) {
      setStatusMessage("该图片已经在参考图列表中。");
      setErrorMessage(null);
      return;
    }

    if (referenceUrls.length >= maxReferenceImages) {
      setErrorMessage(`参考图最多 ${maxReferenceImages} 张，请先删除一张`);
      setStatusMessage(null);
      return;
    }

    if (isInlineImageDataUrl(imageUrl)) {
      setUploadedReferenceImages((current) => [...current, imageUrl]);
    } else {
      setReferenceUrlsText((current) => (current.trim() ? `${current}\n${imageUrl}` : imageUrl));
    }

    setStatusMessage("已加入参考图，调整提示词后再次点击生成");
    setErrorMessage(null);
  }

  function handleOpenPreviewRecord(record: GenerationRecord) {
    setPreviewRecord(record);
  }

  function handleRecallHistoryRecord(record: GenerationRecord) {
    applyEditorState(record.prompt, record.params);
    setStatusMessage("已应用该历史记录的提示词和参数。");
    setErrorMessage(null);
    setPreviewRecord(null);
  }

  function handlePrevShowcasePair() {
    if (showcasePairs.length === 0) {
      return;
    }

    setShowcaseIndex((current) => (current - 1 + showcasePairs.length) % showcasePairs.length);
    setComparePosition(50);
    setShowcasePromptCopied(false);
  }

  function handleNextShowcasePair() {
    if (showcasePairs.length === 0) {
      return;
    }

    setShowcaseIndex((current) => (current + 1) % showcasePairs.length);
    setComparePosition(50);
    setShowcasePromptCopied(false);
  }

  function handleSelectShowcasePair(index: number) {
    if (showcasePairs.length === 0) {
      return;
    }

    setShowcaseIndex(clampNumber(index, 0, showcasePairs.length - 1));
    setComparePosition(50);
    setShowcasePromptCopied(false);
  }

  function handleOpenShowcaseCase(index: number) {
    handleSelectShowcasePair(index);
    setShowShowcasePreview(true);
  }

  async function handleCopyShowcasePrompt() {
    if (!currentShowcasePair?.prompt) {
      return;
    }

    try {
      await copyTextToClipboard(currentShowcasePair.prompt);
      setShowcasePromptCopied(true);
      window.setTimeout(() => setShowcasePromptCopied(false), 1800);
    } catch {
      setShowcasePromptCopied(false);
    }
  }

  async function handleRewritePrompt() {
    if (!scene || rewritingPrompt || (!prompt.trim() && selectedPresets.length === 0)) {
      return;
    }

    if (!hasValidConfig) {
      setShowConfigModal(true);
      return;
    }

    setRewritingPrompt(true);

    try {
      const endpoint = resolveChatEndpoint(apiBaseUrl);
      const selectedRewriteModel = rewriteModelOptions.find((option) => option.value === rewriteModel)
        ?? rewriteModelOptions[0];
      const response = await fetch(getBrowserRequestUrl(endpoint), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: selectedRewriteModel.value,
          temperature: 0.7,
          messages: [
            {
              role: "system",
              content:
                "你是 AI生图工作台里的提示词改写器。请把用户输入改写成一段更适合图像生成的中文提示词，保留用户原意，不要解释，不要分点，不要加引号。"
            },
            {
              role: "user",
              content: [
                `当前场景：${scene.name}`,
                `场景说明：${scene.promptHint}`,
                selectedPresets.length > 0 ? `已选预设：${selectedPresets.join("；")}` : "",
                mode === "whiteBackground" ? `额外要求：${whiteBackgroundRule}` : "",
                prompt.trim()
                  ? `用户原始提示词：${prompt.trim()}`
                  : "用户原始提示词为空，请仅基于当前场景和已选预设补出一版可直接用于生图的提示词。"
              ].filter(Boolean).join("\n")
            }
          ]
        })
      });
      const json = (await response.json()) as ChatCompletionsResponse;

      if (!response.ok) {
        throw new Error(json.error?.message ?? `HTTP ${response.status}`);
      }

      const rewrittenPrompt = extractChatMessageText(json.choices?.[0]?.message?.content);

      if (!rewrittenPrompt) {
        throw new Error("改写结果为空");
      }

      setPrompt(rewrittenPrompt);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? normalizeBrowserFetchError(resolveChatEndpoint(apiBaseUrl), error) : "改写失败",
      );
      setStatusMessage(null);
    } finally {
      setRewritingPrompt(false);
    }
  }

  function updateComparePositionFromClientX(clientX: number) {
    const rect = compareStageRef.current?.getBoundingClientRect();

    if (!rect || rect.width === 0) {
      return;
    }

    const next = ((clientX - rect.left) / rect.width) * 100;
    setComparePosition(Math.round(clampNumber(next, 0, 100)));
  }

  function handleComparePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!canInteractShowcaseCompare) {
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

  async function handleGenerate() {
    if (!hasValidConfig) {
      setShowConfigModal(true);
      return;
    }

    if (currentScene.requiresReferenceImageToGenerate && referenceUrls.length === 0) {
      setErrorMessage("请先上传至少一张参考图。");
      return;
    }

    if (!prompt.trim() && selectedPresets.length === 0 && !currentScene.allowReferenceOnly) {
      setErrorMessage("请先填写提示词，或至少选择一个预设风格。");
      return;
    }

    if (referenceUrls.length > maxReferenceImages) {
      setErrorMessage(`参考图最多 ${maxReferenceImages} 张，请先删除多余图片。`);
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    setStatusMessage("正在请求图像接口...");
    setGenerationProgress(6);
    setPreviewRecord(null);

    if (generationProgressTimerRef.current !== null) {
      window.clearInterval(generationProgressTimerRef.current);
    }

    generationProgressTimerRef.current = window.setInterval(() => {
      setGenerationProgress((current) => {
        if (current >= 80) {
          return current;
        }

        return current + (80 - current) * 0.08;
      });
    }, 200);

    try {
      const finalPrompt = buildPrompt(currentScene, prompt, selectedPresets, mode);
      const result = await generateImages({
        apiBaseUrl,
        apiKey,
        model,
        prompt: finalPrompt,
        params,
        sceneId: currentScene.id
      });

      if (generationProgressTimerRef.current !== null) {
        window.clearInterval(generationProgressTimerRef.current);
        generationProgressTimerRef.current = null;
      }

      setGenerationProgress(100);
      setLastGenerated(result.records);
      setStatusMessage(`生成成功 · ${result.records.length} 张，日志已写入本地。`);
    } catch (error) {
      if (generationProgressTimerRef.current !== null) {
        window.clearInterval(generationProgressTimerRef.current);
        generationProgressTimerRef.current = null;
      }

      setGenerationProgress(0);
      setErrorMessage(error instanceof Error ? error.message : "生成失败");
      setStatusMessage(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex h-[calc(100vh-0px)] min-h-0">
          <section className="xl:sticky xl:top-0 xl:h-[calc(100vh-0px)] xl:w-[380px] xl:shrink-0">
            <div className="flex h-full flex-col border-r border-ink-border bg-ink-surface">
              <div className="space-y-2 border-b border-ink-border px-5 pb-4 pt-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="返回"
                    onClick={() => navigate("/")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-ctrl border border-ink-border text-ink-sub transition-all duration-200 ease-layout hover:border-ink-muted hover:bg-ink-elevated hover:text-ink-text"
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <h1 className="font-display text-[17px] font-semibold track-tight-2 text-ink-text">
                    {scene.name}
                  </h1>
                </div>
                <p className="text-[12px] leading-relaxed text-ink-sub">{scene.description}</p>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setPromptPickerOpen((current) => !current)}
                    aria-expanded={promptPickerOpen}
                    aria-haspopup="listbox"
                    className="flex w-full items-center justify-between gap-2 rounded-ctrl border border-ink-border bg-ink-elevated px-3 py-2 text-[13px] text-ink-text transition-colors hover:border-ink-muted"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles size={14} className="text-accent" />
                      我的提示词{filteredPromptTemplates.length > 0 ? ` · ${filteredPromptTemplates.length}` : ""}
                    </span>
                    <ChevronDown
                      size={14}
                      className={cn("text-ink-sub transition-transform", promptPickerOpen && "rotate-180")}
                    />
                  </button>

                  {promptPickerOpen ? (
                    <div role="listbox" aria-label="我的提示词" className="space-y-3 rounded-[24px] border border-ink-border bg-ink-bg p-3">
                      <div className="relative">
                        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                        <input
                          type="search"
                          value={promptPickerQuery}
                          onChange={(event) => setPromptPickerQuery(event.target.value)}
                          placeholder="搜索名称..."
                          aria-label="搜索我的提示词"
                          className="h-9 w-full rounded-ctrl border border-ink-border bg-ink-elevated pl-9 pr-3 text-[13px] text-ink-text placeholder:text-ink-muted focus-glow"
                        />
                      </div>

                      <div role="tablist" aria-label="筛选范围" className="grid grid-cols-2 gap-2">
                        {[
                          { value: "currentScene", label: "当前场景" },
                          { value: "all", label: "全部场景" }
                        ].map((option) => {
                          const active = promptPickerScope === option.value;

                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setPromptPickerScope(option.value as "currentScene" | "all")}
                              className={cn(
                                "h-8 rounded-ctrl border text-[12px] font-medium transition-colors",
                                active
                                  ? "border-accent/55 bg-accent/12 text-accent"
                                  : "border-ink-border bg-ink-elevated text-ink-sub hover:text-ink-text",
                              )}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="max-h-[280px] space-y-1.5 overflow-y-auto pr-1">
                        {templates.length === 0 ? (
                          <div className="rounded-ctrl border border-dashed border-ink-border bg-ink-elevated/50 p-4 text-center">
                            <p className="text-[12px] text-ink-sub">
                              {promptPickerScope === "currentScene"
                                ? `「${scene.name}」还没有保存的提示词`
                                : "还没有保存任何提示词"}
                            </p>
                            <p className="mt-1 text-[11px] text-ink-muted">
                              点击 ControlPanel 底部的 ✦ 保存按钮，把当前提示词存为模板。
                            </p>
                          </div>
                        ) : filteredPromptTemplates.length === 0 ? (
                          <div className="rounded-ctrl border border-dashed border-ink-border bg-ink-elevated/50 p-4 text-center">
                            <p className="text-[12px] text-ink-sub">没有匹配的提示词</p>
                          </div>
                        ) : (
                          filteredPromptTemplates.map((template) => (
                            <div
                              key={template.id}
                              role="option"
                              aria-selected="false"
                              className="group rounded-ctrl border border-ink-border bg-ink-elevated p-3 transition-colors hover:border-ink-muted"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[13px] font-medium text-ink-text">
                                    {template.name}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1">
                                    {template.sceneId === null ? (
                                      <span className="rounded-full bg-ink-bg px-2 py-0.5 text-[10px] text-ink-muted">
                                        跨场景
                                      </span>
                                    ) : null}
                                    {template.tags.map((tag) => (
                                      <span key={tag} className="rounded-full bg-ink-bg px-2 py-0.5 text-[10px] text-ink-sub">
                                        #{tag}
                                      </span>
                                    ))}
                                    <span className="text-[10px] text-ink-muted">
                                      {formatPromptTemplateLastUsed(template.lastUsedAt)} · 用过 {template.usageCount} 次
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleApplyTemplate(template)}
                                  className="shrink-0 rounded-ctrl bg-[linear-gradient(135deg,#e6c17e,#c9a96e)] px-3 py-1.5 text-[12px] font-medium text-black transition-opacity hover:opacity-90"
                                >
                                  应用
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="flex justify-end border-t border-ink-border pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPromptPickerOpen(false);
                            navigate("/library");
                          }}
                          className="text-[12px] text-ink-muted underline-offset-4 transition hover:text-ink-sub hover:underline"
                        >
                          管理我的提示词 →
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                {scene.supportsReferenceImage ? (
                  <FieldSection
                    title="参考"
                    hint={scene.id === "freeform" ? undefined : scene.referenceImageHint}
                  >
                    <div className="space-y-3">
                      {referencePreviewItems.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {referencePreviewItems.map((item) => (
                            <div
                              key={item.id}
                              className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-ctrl border border-ink-border bg-ink-bg"
                            >
                              <button
                                type="button"
                                onClick={() => window.open(item.src, "_blank", "noopener,noreferrer")}
                                aria-label={`查看${item.label}`}
                                className="block h-full w-full"
                              >
                                <img
                                  src={item.src}
                                  alt={item.label}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveReferenceItem(item)}
                                className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/10 bg-black/55 text-ivory/80 backdrop-blur transition hover:text-white"
                                aria-label={`移除${item.label}`}
                              >
                                <X size={11} />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      <div
                        role="button"
                        tabIndex={referencePreviewItems.length >= maxReferenceImages ? -1 : 0}
                        aria-label="拖入图片或点击上传；或粘贴公网 URL"
                        aria-disabled={referencePreviewItems.length >= maxReferenceImages}
                        onClick={() => {
                          if (referencePreviewItems.length < maxReferenceImages) {
                            referenceFileInputRef.current?.click();
                          }
                        }}
                        onKeyDown={(event) => {
                          if (
                            referencePreviewItems.length < maxReferenceImages &&
                            (event.key === "Enter" || event.key === " ")
                          ) {
                            event.preventDefault();
                            referenceFileInputRef.current?.click();
                          }
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          setReferenceDragActive(false);
                          if (event.dataTransfer?.files?.length) {
                            void appendReferenceFiles(Array.from(event.dataTransfer.files));
                          }
                        }}
                        onDragOver={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          setReferenceDragActive(true);
                        }}
                        onDragLeave={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          setReferenceDragActive(false);
                        }}
                        className={cn(
                          "flex cursor-pointer select-none flex-col items-center justify-center gap-1.5 rounded-ctrl border border-dashed px-3 py-5 text-center transition-colors",
                          referenceDragActive
                            ? "border-accent/55 bg-accent/5"
                            : "border-ink-border bg-ink-bg hover:border-ink-muted",
                          referencePreviewItems.length >= maxReferenceImages && "cursor-not-allowed opacity-50",
                        )}
                      >
                        <Upload size={18} className="text-ink-sub" />
                        <p className="text-[12px] text-ink-text">
                          {referencePreviewItems.length >= maxReferenceImages
                            ? `已达上限（${maxReferenceImages} 张）`
                            : "拖入图片或点击上传；或粘贴公网 URL"}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          支持 PNG / JPG / WEBP，单张最大 20.0MB
                          {referencePreviewItems.length > 0
                            ? `（剩余 ${Math.max(0, maxReferenceImages - referencePreviewItems.length)}）`
                            : ""}
                        </p>
                        <input
                          ref={referenceFileInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          hidden
                          onChange={(event) => void handleReferenceFilesChange(event)}
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative min-w-0 flex-1">
                          <LinkIcon size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                          <input
                            type="url"
                            inputMode="url"
                            value={referenceUrlInput}
                            onChange={(event) => setReferenceUrlInput(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                handleAddReferenceUrl();
                              }
                            }}
                            placeholder="https://example.com/image.png"
                            aria-label="参考图公网 URL"
                            disabled={referencePreviewItems.length >= maxReferenceImages}
                            className="h-10 w-full rounded-ctrl border border-ink-border bg-ink-elevated pl-9 pr-3 text-[13px] text-ink-text placeholder:text-ink-muted focus-glow"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddReferenceUrl}
                          disabled={referenceUrlInput.trim().length === 0 || referencePreviewItems.length >= maxReferenceImages}
                          aria-label="添加参考图 URL"
                          className={cn(
                            "inline-flex items-center gap-2 rounded-ctrl border border-ink-border bg-ink-elevated px-3 py-2 text-[12px] text-ink-sub transition-colors",
                            referenceUrlInput.trim().length > 0 && referencePreviewItems.length < maxReferenceImages
                              ? "hover:border-ink-muted hover:text-ink-text"
                              : "cursor-not-allowed opacity-50",
                          )}
                        >
                          <Plus size={14} />
                          添加
                        </button>
                      </div>
                    </div>
                  </FieldSection>
                ) : null}

                <FieldSection title="模式" hint="白底锁定纯白背景，过亚马逊 / Temu 主图自检">
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="模式">
                    {modeOptions.map((option) => {
                      const active = mode === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setMode(option.value)}
                          className={cn(
                            "h-9 rounded-ctrl border text-sm font-medium transition-all duration-200 ease-layout",
                            active
                              ? "border-accent/55 bg-accent/12 text-accent"
                              : "border-ink-border bg-ink-elevated/60 text-ink-sub hover:border-ink-muted hover:text-ink-text",
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </FieldSection>

                <FieldSection title="提示词">
                  <div className="space-y-1.5">
                    <textarea
                      value={prompt}
                      maxLength={maxPromptLength}
                      rows={5}
                      placeholder={scene.promptPlaceholder ?? "描述你想要的画面。⌘ + Enter 直接生成。"}
                      onChange={(event) => setPrompt(event.target.value)}
                      className="min-h-[88px] w-full resize-y rounded-ctrl border border-ink-border bg-ink-elevated/40 px-3 py-2 text-[13px] leading-relaxed text-ink-text placeholder:text-ink-muted transition-all duration-200 ease-layout hover:border-ink-muted focus-glow disabled:opacity-50"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-ink-muted">
                        {prompt.length} / {maxPromptLength}
                      </span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleRewritePrompt()}
                          disabled={rewritingPrompt || (!prompt.trim() && selectedPresets.length === 0)}
                          className={cn(
                            "inline-flex h-7 items-center gap-1.5 rounded-ctrl border px-2.5 text-[11.5px] font-medium transition-all duration-200 ease-layout focus-glow",
                            rewritingPrompt || (!prompt.trim() && selectedPresets.length === 0)
                              ? "cursor-not-allowed border-ink-border text-ink-muted opacity-60"
                              : "border-ink-border text-ink-sub hover:border-ink-muted hover:text-ink-text",
                          )}
                        >
                          <Sparkles size={12} />
                          {rewritingPrompt ? "改写中..." : "AI 改写"}
                        </button>

                        <div className="relative">
                          <select
                            aria-label="AI 改写模型"
                            value={rewriteModel}
                            onChange={(event) =>
                              setRewriteModel(event.target.value as (typeof rewriteModelOptions)[number]["value"])}
                            className="h-7 cursor-pointer appearance-none rounded-ctrl border border-ink-border bg-ink-elevated pl-2 pr-6 text-[11px] text-ink-sub transition-colors duration-150 hover:border-ink-muted hover:text-ink-text focus-glow"
                          >
                            {rewriteModelOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            size={12}
                            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </FieldSection>

                {scene.presetSnippets.length > 0 ? (
                  <FieldSection title="预设风格" hint="可多选，将自动追加到提示词">
                    <div className="grid grid-cols-1 gap-2">
                      {scene.presetSnippets.map((preset) => {
                        const active = selectedPresets.includes(preset);
                        const meta = getPresetMeta(preset);
                        const renderPlainPreset = !meta.detail && preset.length > 28;

                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => togglePreset(preset)}
                            className={cn(
                              "flex items-start justify-between gap-3 rounded-ctrl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30",
                              active
                                ? "border-accent/45 bg-accent/10"
                                : "border-ink-border bg-ink-bg hover:border-ink-muted",
                            )}
                          >
                            <div className="min-w-0">
                              {renderPlainPreset ? (
                                <div className="flex items-start gap-2">
                                  <p
                                    className={cn(
                                      "text-[11.5px] font-medium leading-[1.45]",
                                      active ? "text-ink-text" : "text-ink-sub",
                                    )}
                                  >
                                    {preset}
                                  </p>
                                  {active ? (
                                    <span className="mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-accent text-ink-bg">
                                      <Check size={9} strokeWidth={3} />
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-start gap-2">
                                    <p
                                      className={cn(
                                        "text-[12.5px] font-semibold leading-snug tracking-tight",
                                        active ? "text-accent" : "text-ink-text",
                                      )}
                                    >
                                      {meta.label}
                                    </p>
                                    {active ? (
                                      <span className="mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-accent text-ink-bg">
                                        <Check size={9} strokeWidth={3} />
                                      </span>
                                    ) : null}
                                  </div>
                                  {meta.detail ? (
                                    <p
                                      className={cn(
                                        "mt-1 text-[11px] leading-[1.45]",
                                        active ? "text-ink-sub" : "text-ink-muted",
                                      )}
                                    >
                                      {meta.detail}
                                    </p>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </FieldSection>
                ) : null}

                <FieldSection title="尺寸">
                  <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="尺寸比例">
                    {sizeOptions.map((option) => {
                      const active = size === option.value;
                      const swatch = getSizeSwatch(option);

                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setSize(option.value)}
                          className={cn(
                            "flex h-20 flex-col items-center justify-center gap-1 rounded-ctrl border px-2 transition-colors focus-glow",
                            active
                              ? "border-accent/55 bg-ink-elevated"
                              : "border-ink-border bg-ink-bg hover:border-ink-muted",
                          )}
                        >
                          <span
                            className={cn(
                              "block rounded-[2px]",
                              active ? "bg-[linear-gradient(135deg,#e6c17e,#c9a96e)]" : "bg-ink-muted",
                            )}
                            style={{ width: swatch.width, height: swatch.height }}
                            aria-hidden="true"
                          />
                          <span
                            className={cn(
                              "text-[11px] font-medium",
                              active ? "text-ink-text" : "text-ink-sub",
                            )}
                          >
                            {option.label}
                          </span>
                          {option.slow ? (
                            <span className="text-[10px] leading-none text-ink-muted">较慢</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </FieldSection>

                <FieldSection title="质量">
                  <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="生成质量">
                    {qualityOptions.map((option) => {
                      const active = quality === option.value;

                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setQuality(option.value)}
                          className={cn(
                            "flex h-14 flex-col items-center justify-center rounded-ctrl border transition-colors focus-glow",
                            active
                              ? "border-accent/55 bg-ink-elevated"
                              : "border-ink-border bg-ink-bg hover:border-ink-muted",
                          )}
                        >
                          <span
                            className={cn(
                              "text-sm font-semibold",
                              active ? "text-ink-text" : "text-ink-sub",
                            )}
                          >
                            {option.label}
                          </span>
                          <span className="mt-0.5 text-[11px] text-ink-muted">{option.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </FieldSection>
              </div>

              <div className="space-y-2 border-t border-ink-border bg-ink-surface px-5 py-4">
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={!canSubmit}
                  className={cn(
                    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-ctrl px-5 text-[15px] font-medium transition-all duration-200 ease-layout",
                    highlightGenerateButton
                      ? "bg-accent text-black shadow-glow hover:bg-accent-hi"
                      : "border border-ink-border bg-ink-elevated text-ink-muted",
                    !canSubmit && "cursor-not-allowed",
                    busy && "opacity-85",
                  )}
                >
                  <Sparkles size={16} />
                  {busy ? "生成中..." : "生成"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaveModal(true)}
                  disabled={!canSavePrompt}
                  aria-label="保存到我的提示词库"
                  className={cn(
                    "flex w-full items-center justify-center gap-1.5 rounded-ctrl border border-ink-border bg-ink-elevated py-2 text-[12px] text-ink-sub transition-colors",
                    canSavePrompt
                      ? "hover:border-ink-muted hover:text-ink-text"
                      : "cursor-not-allowed opacity-50",
                  )}
                >
                  <Bookmark size={13} />
                  保存到我的提示词库
                </button>
                <p className="text-2xs text-center text-ink-muted">⌘ + Enter 直接生成</p>
              </div>
            </div>
          </section>

          <div className="flex min-w-0 flex-1 flex-col bg-ink-bg">
            <div className="min-h-0 flex-1 overflow-y-auto p-8">
              {stageState === "idle" ? (
                showcaseUsesCaseGrid ? (
                  showcasePairs.length === 0 ? (
                    <div className="mx-auto flex h-full w-full max-w-[720px] flex-col items-center justify-center gap-3 text-center">
                      <p className="text-[14px] text-ink-sub">案例数据加载中</p>
                    </div>
                  ) : (
                    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-5">
                      <header className="space-y-1.5">
                        <h3 className="text-2xl font-semibold text-ink-text track-tight-2">
                          案例参考 · {showcasePairs.length} 种风格
                        </h3>
                        <p className="text-sm text-ink-sub">
                          点击任一案例查看商家原图组与 AI 成片，复制 prompt 后调整左侧参数即可一键生成
                        </p>
                      </header>
                      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                        {showcasePairs.map((pair: SourceShowcasePair, index: number) => (
                          <ShowcaseCaseCard
                            key={`${pair.after}-${index}`}
                            pair={pair}
                            index={index}
                            onOpen={handleOpenShowcaseCase}
                          />
                        ))}
                      </div>
                    </div>
                  )
                ) : currentShowcasePair ? (
                  <div className="mx-auto flex h-full w-full max-w-[720px] flex-col items-stretch gap-4">
                    <header className="space-y-1.5 text-center">
                      <h3 className="font-display text-xl font-semibold text-ink-text track-tight-1">
                        {scene.id === "product-main" ? "产品主图·样张" : `「${scene.name}」效果示例`}
                      </h3>
                      <p className="text-sm text-ink-sub">
                        拖动中线对比左右。调好左侧参数后生成你的版本。
                      </p>
                    </header>
                    <ShowcaseCompareStage
                      pair={currentShowcasePair}
                      pairs={showcasePairs}
                      currentIndex={safeShowcaseIndex}
                      hasMultiple={hasMultipleShowcasePairs}
                      comparePosition={comparePosition}
                      compareDragActive={compareDragActive}
                      compareStageRef={compareStageRef}
                      onPointerDown={handleComparePointerDown}
                      onPointerMove={handleComparePointerMove}
                      onPointerUp={handleComparePointerUp}
                      onPointerCancel={() => setCompareDragActive(false)}
                      onOpenPreview={() => setShowShowcasePreview(true)}
                      onPrev={handlePrevShowcasePair}
                      onNext={handleNextShowcasePair}
                      onSelectIndex={handleSelectShowcasePair}
                      promptCopied={showcasePromptCopied}
                      onCopyPrompt={handleCopyShowcasePrompt}
                      onComparePositionChange={setComparePosition}
                      hideBeforePanel={!scene.supportsReferenceImage}
                    />

                    <p className="text-center text-xs text-ink-muted">⌘ + Enter 直接生成</p>
                  </div>
                ) : (
                  <div className="flex h-full min-h-[400px] flex-col items-center justify-center gap-4 text-center">
                    <div className="flex h-24 w-24 items-center justify-center rounded-4 border border-ink-border bg-ink-elevated">
                      <EmptyStateIcon size={44} strokeWidth={1.5} className="text-ink-sub" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-display text-xl font-semibold text-ink-text track-tight-1">
                        {scene.name}
                      </h3>
                      <p className="max-w-md text-base text-ink-sub">
                        在左侧调好参数，按「生成」开始。
                      </p>
                      <p className="text-xs text-ink-muted">⌘ + Enter 直接生成</p>
                    </div>
                  </div>
                )
              ) : null}

              {stageState === "loading" ? (
                <div className="relative">
                  <div className="sh-pop sticky top-0 z-10 mb-6 flex items-center gap-3 rounded-3 border border-ink-border bg-ink-modal/95 px-4 py-3 backdrop-blur">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-ink-text">生成中…</span>
                        <span className="text-xs tabular-nums text-ink-sub">
                          {Math.round(generationProgress)}%
                        </span>
                      </div>
                      <div className="relative h-px w-full overflow-hidden bg-ink-elevated">
                        <div
                          className="absolute inset-y-0 left-0 bg-accent transition-[width] duration-normal ease-out"
                          style={{ width: `${Math.max(0, Math.min(100, generationProgress))}%` }}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBusy(false);
                        setGenerationProgress(0);
                        if (generationProgressTimerRef.current !== null) {
                          window.clearInterval(generationProgressTimerRef.current);
                          generationProgressTimerRef.current = null;
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-ctrl border border-ink-border bg-ink-elevated px-3 py-2 text-sm text-ink-sub transition-colors duration-normal hover:border-ink-muted hover:text-ink-text"
                    >
                      <X size={14} />
                      取消
                    </button>
                  </div>

                  <div className={count === 1 ? "grid grid-cols-1 mx-auto max-w-[640px]" : "grid grid-cols-2 gap-3"}>
                    {Array.from({ length: count }, (_, index) => (
                      <div
                        key={index}
                        className="shimmer aspect-square rounded-3 border border-ink-border"
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {stageState === "error" ? (
                <div className="flex h-full min-h-[400px] items-center justify-center">
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="sh-soft flex w-full max-w-md flex-col items-center gap-4 rounded-4 border border-err/40 bg-err/5 p-6 text-center"
                  >
                    <TriangleAlert size={32} strokeWidth={1.5} className="text-err" aria-hidden="true" />
                    <div className="space-y-2">
                      <h3 className="font-display text-xl font-semibold text-ink-text track-tight-1">生成失败</h3>
                      <p className="text-sm leading-relaxed text-ink-sub">{errorMessage}</p>
                    </div>
                    <div className="flex w-full max-w-[260px] flex-col items-stretch gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => void handleGenerate()}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-ctrl bg-[linear-gradient(135deg,#e6c17e,#c9a96e)] px-4 py-2 text-sm font-medium text-black"
                      >
                        <RotateCcw size={14} />
                        重新生成
                      </button>
                      {!hasValidConfig ? (
                        <button
                          type="button"
                          onClick={() =>
                            navigate("/settings", {
                              state: { from: `${location.pathname}${location.search}${location.hash}` }
                            })
                          }
                          className="inline-flex w-full items-center justify-center gap-2 rounded-ctrl border border-ink-border bg-ink-elevated px-4 py-2 text-sm text-ink-sub transition-colors hover:border-ink-muted hover:text-ink-text"
                        >
                          <Lock size={14} />
                          打开设置 · 检查 API Key
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              {stageState === "result" ? (
                <div className={getResultGridClassName(resultsToShow.length)}>
                  {resultsToShow.map((record, index) => {
                    const imageSrc = record.imageUrl;
                    const canContinue = Boolean(record.imageUrl);

                    return (
                      <div
                        key={`${imageSrc ?? "empty"}-${index}`}
                        className={cn(
                          "lift group relative aspect-square overflow-hidden rounded-[24px] border border-ink-border bg-ink-elevated",
                          getResultGridItemClassName(resultsToShow.length, index),
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenPreviewRecord(record)}
                          aria-label={`查看第 ${index + 1} 张大图`}
                          className="block h-full w-full cursor-pointer overflow-hidden text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60"
                        >
                          {imageSrc ? (
                            <img
                              src={imageSrc}
                              alt={`生成结果 ${index + 1}`}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-xs text-ink-muted">
                              加载失败
                            </span>
                          )}
                        </button>

                        <div className="absolute right-2 top-2 z-10 flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                          <button
                            type="button"
                            aria-label="下载"
                            title="下载"
                            onClick={() => void handleDownloadRecord(record, index)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-ctrl border border-ink-border bg-ink-bg/70 text-ink-text backdrop-blur-sm transition-colors hover:border-ink-muted"
                          >
                            <Download size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label="放大"
                            title="放大"
                            onClick={() => handleOpenPreviewRecord(record)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-ctrl border border-ink-border bg-ink-bg/70 text-ink-text backdrop-blur-sm transition-colors hover:border-ink-muted"
                          >
                            <Expand size={14} />
                          </button>
                          {canContinue ? (
                            <button
                              type="button"
                              aria-label="用此图继续编辑"
                              title="用此图继续编辑"
                              onClick={() => handleContinueEditingFromImage(record.imageUrl ?? "")}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-ctrl border border-ink-border bg-ink-bg/70 text-ink-text backdrop-blur-sm transition-colors hover:border-ink-muted"
                            >
                              <PenLine size={14} />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <aside
            className={cn(
              "shrink-0 border-l border-ink-border bg-ink-surface transition-[width] duration-300 ease-out",
              historyCollapsed ? "w-12" : "w-[200px]",
            )}
            aria-label="本场景历史"
          >
            <div className="flex h-full flex-col">
              <div className="flex h-12 items-center justify-between border-b border-ink-border px-2">
                {!historyCollapsed ? (
                  <span className="px-2 text-[12px] font-semibold text-ink-text">本场景历史</span>
                ) : null}
                <button
                  type="button"
                  aria-label={historyCollapsed ? "展开历史" : "折叠历史"}
                  onClick={() => setHistoryCollapsed((current) => !current)}
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-ctrl text-ink-sub transition-colors hover:bg-ink-elevated hover:text-ink-text",
                    historyCollapsed && "mx-auto",
                  )}
                >
                  {historyCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
                </button>
              </div>

              {historyCollapsed ? (
                    <div className="flex flex-1 items-start justify-center pt-4">
                  <span
                    className="text-[11px] font-medium uppercase tracking-wider text-ink-sub"
                    style={{ writingMode: "vertical-rl" }}
                  >
                    历史
                  </span>
                </div>
              ) : (
                <div className="flex-1 space-y-2 overflow-y-auto px-2 py-2">
                  {recentHistory.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 pt-8 text-ink-muted">
                      <ImageOff size={20} />
                      <p className="text-center text-[11px]">尚无作品</p>
                    </div>
                  ) : (
                    recentHistory.slice(0, 20).map((record) => (
                      <button
                        key={record.id}
                        type="button"
                        onClick={() => handleOpenPreviewRecord(record)}
                        title={`${record.promptSummary}\n\n点击放大查看`}
                        className="focus-glow flex w-full flex-col items-stretch gap-1.5 rounded-ctrl border border-transparent p-1.5 text-left transition-colors hover:border-ink-border hover:bg-ink-elevated"
                      >
                        <div className="relative aspect-square overflow-hidden rounded-[6px] bg-ink-elevated">
                          {record.imageUrl ? (
                            <img
                              src={record.imageUrl}
                              alt={record.promptSummary || "历史记录"}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : null}
                          <span className="absolute bottom-1 right-1 rounded-[4px] border border-ink-border bg-ink-bg/80 px-1.5 py-0.5 text-[10px] font-medium text-ink-text">
                            {formatHistoryRelativeTime(record.createdAt)}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-[11px] leading-snug text-ink-sub">
                          {record.promptSummary || "（无提示词）"}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
      </div>

      <ShowcasePreviewModal
        open={showShowcasePreview}
        sceneName={scene.name}
        pairs={showcasePairs}
        currentIndex={safeShowcaseIndex}
        forceSingleBeforeImage={showcaseUsesCaseGrid}
        onSelectIndex={handleSelectShowcasePair}
        onPrev={handlePrevShowcasePair}
        onNext={handleNextShowcasePair}
        onClose={() => setShowShowcasePreview(false)}
      />

      {previewRecord ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-bg/80 p-6 backdrop-blur-sm"
          onClick={() => setPreviewRecord(null)}
          role="presentation"
        >
          <div
            className="relative flex h-[80vh] w-[80vw] max-w-[1100px] overflow-hidden rounded-[28px] border border-ink-border bg-ink-modal shadow-overlay"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="结果大图"
          >
            <button
              type="button"
              onClick={() => setPreviewRecord(null)}
              aria-label="关闭"
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-ctrl border border-ink-border bg-ink-bg/70 text-ink-text backdrop-blur-sm transition-colors hover:border-ink-muted"
            >
              <X size={16} />
            </button>

            <div className="flex min-w-0 flex-[7] items-center justify-center bg-ink-bg p-6">
              {previewRecord.imageUrl ? (
                <button
                  type="button"
                  aria-label="点击放大查看原图"
                  title="点击放大查看"
                  className="max-h-full max-w-full overflow-hidden rounded-[20px] focus-glow"
                  onClick={() => window.open(previewRecord.imageUrl, "_blank", "noopener,noreferrer")}
                >
                  <img
                    src={previewRecord.imageUrl}
                    alt={previewRecord.prompt.slice(0, 40)}
                    className="block max-h-full max-w-full rounded-[20px] object-contain"
                  />
                </button>
              ) : (
                <div className="text-sm text-ink-muted">图像加载失败</div>
              )}
            </div>

            <div className="min-w-0 flex-[3] space-y-5 overflow-y-auto border-l border-ink-border p-6">
              <div className="space-y-1.5">
                <h3 className="text-[13px] font-medium text-ink-text">提示词</h3>
                <div className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-[18px] border border-ink-border bg-ink-bg p-3 font-mono text-[12px] leading-relaxed text-ink-text">
                  {previewRecord.prompt || "—"}
                </div>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[13px] font-medium text-ink-text">参数</h3>
                <dl className="grid grid-cols-2 gap-y-2 text-[12px]">
                  <div>
                    <dt className="text-ink-muted">尺寸</dt>
                    <dd className="text-ink-text">{previewRecord.params.size}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">数量</dt>
                    <dd className="text-ink-text">{previewRecord.params.n}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">质量</dt>
                    <dd className="text-ink-text">{previewRecord.params.quality}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">模型</dt>
                    <dd className="text-ink-text">{previewRecord.model}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">耗时</dt>
                    <dd className="text-ink-text">{previewRecord.latencyMs ? `${previewRecord.latencyMs} ms` : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">创建</dt>
                    <dd className="text-ink-text">{new Date(previewRecord.createdAt).toLocaleString("zh-CN")}</dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-ctrl bg-[linear-gradient(135deg,#e6c17e,#c9a96e)] py-2.5 text-sm font-medium text-black"
                  onClick={() =>
                    previewRecord.imageUrl
                      ? void handleDownloadRecord(previewRecord, 0)
                      : undefined
                  }
                  disabled={!previewRecord.imageUrl}
                >
                  <Download size={14} />
                  下载原图
                </button>
                <button
                  type="button"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-ctrl border border-ink-border bg-ink-elevated py-2.5 text-sm text-ink-sub transition-colors hover:border-ink-muted hover:text-ink-text"
                  onClick={() => handleRecallHistoryRecord(previewRecord)}
                >
                  <RotateCcw size={14} />
                  应用当前参数
                </button>
                {previewRecord.imageUrl ? (
                  <button
                    type="button"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-ctrl border border-ink-border bg-ink-elevated py-2.5 text-sm text-ink-sub transition-colors hover:border-ink-muted hover:text-ink-text"
                    onClick={() => handleContinueEditingFromImage(previewRecord.imageUrl ?? "")}
                  >
                    <PenLine size={14} />
                    用此图继续编辑
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <ConfigPromptModal
        open={showConfigModal}
        contextHint={`使用「${scene.name}」生成需要先配置 API。仅需 baseURL + Key，约 30 秒。`}
        onClose={() => setShowConfigModal(false)}
        onSaved={() => {
          setShowConfigModal(false);
          window.setTimeout(() => {
            void handleGenerate();
          }, 0);
        }}
      />

      <SaveTemplateModal
        open={showSaveModal}
        sceneId={scene.id}
        sceneName={scene.name}
        prompt={prompt}
        params={params}
        onClose={() => setShowSaveModal(false)}
        onSaved={() => setStatusMessage("已保存到我的提示词库")}
      />
    </>
  );
}

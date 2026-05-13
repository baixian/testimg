import { useMemo, useState } from "react";
import { Copy, Search, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { db } from "@/db";
import type { PromptTemplateRecord } from "@/db/schema";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { deletePromptTemplate, markPromptTemplateUsed } from "@/lib/data/prompt-templates";
import { useLiveQueryState } from "@/lib/data/useLiveQueryState";
import { stashGeneratorDraft } from "@/lib/generator-session";

export function LibraryListPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"all" | "bound" | "global">("all");

  const templates = useLiveQueryState<PromptTemplateRecord[]>(
    () => db.userPrompts.orderBy("lastUsedAt").reverse().toArray(),
    [],
    [],
  );

  const filtered = useMemo(() => {
    return templates.filter((template) => {
      const matchesQuery =
        query.trim().length === 0 ||
        template.name.toLowerCase().includes(query.trim().toLowerCase()) ||
        template.prompt.toLowerCase().includes(query.trim().toLowerCase()) ||
        template.tags.some((tag) => tag.toLowerCase().includes(query.trim().toLowerCase()));

      const matchesScope =
        scope === "all" ||
        (scope === "bound" && template.sceneId !== null) ||
        (scope === "global" && template.sceneId === null);

      return matchesQuery && matchesScope;
    });
  }, [templates, query, scope]);

  async function handleApply(template: PromptTemplateRecord) {
    if (!template.sceneId) {
      await window.navigator.clipboard.writeText(template.prompt);
      return;
    }

    stashGeneratorDraft({
      sceneId: template.sceneId,
      prompt: template.prompt,
      params: template.params
    });

    if (typeof template.id === "number") {
      await markPromptTemplateUsed(template.id);
    }

    navigate(`/app/${template.sceneId}`);
  }

  return (
    <div className="px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <SectionHeading
          eyebrow="Prompt Library"
          title="提示词库"
          description="这里已经接上真实模板数据。Generator 页面可以保存模板，这里可以搜索、过滤、删除，并回到对应场景继续使用。"
        />

        <div className="flex flex-col gap-3 rounded-[28px] border border-ink-border bg-ink-surface/60 p-4 shadow-card md:flex-row md:items-center md:justify-between">
          <div className="relative w-full max-w-md">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索名称、prompt 或标签"
              className="h-11 w-full rounded-[18px] border border-ink-border bg-ink-bg/70 pl-10 pr-3 text-sm text-ink-text outline-none transition placeholder:text-ink-muted focus:border-accent/35"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { value: "all", label: "全部" },
              { value: "bound", label: "绑定场景" },
              { value: "global", label: "跨场景" }
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setScope(option.value as typeof scope)}
                className={`rounded-full px-4 py-2 text-xs transition ${
                  scope === option.value
                    ? "bg-accent text-black"
                    : "border border-ink-border bg-ink-elevated text-ink-sub hover:text-ink-text"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.length === 0 ? (
            <article className="rounded-[28px] border border-dashed border-ink-border bg-ink-surface/50 p-6 text-sm text-ink-sub">
              当前没有匹配的模板。先去某个场景保存模板，或放宽筛选条件。
            </article>
          ) : (
            filtered.map((template) => (
              <article
                key={template.id}
                className="rounded-[28px] border border-ink-border bg-ink-surface/70 p-6 shadow-card"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-ink-muted">
                      {template.sceneId ?? "global"}
                    </p>
                    <h2 className="mt-3 font-display text-2xl tracking-[-0.04em] text-ink-text">
                      {template.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => (typeof template.id === "number" ? deletePromptTemplate(template.id) : undefined)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-ink-border text-ink-sub transition hover:border-err/30 hover:text-err"
                    aria-label={`删除模板 ${template.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <p className="mt-4 line-clamp-5 text-sm leading-7 text-ink-sub">{template.prompt}</p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {template.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-ink-border bg-ink-bg/60 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-ink-sub"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="mt-4 text-xs text-ink-muted">
                  用过 {template.usageCount} 次 · 最近使用 {new Date(template.lastUsedAt).toLocaleString("zh-CN")}
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-ink-border pt-4">
                  <button
                    type="button"
                    onClick={() => void handleApply(template)}
                    className="inline-flex items-center gap-2 rounded-full border border-ink-border px-4 py-2 text-sm text-ink-text transition hover:border-accent/30 hover:text-accent"
                  >
                    <Copy size={14} />
                    {template.sceneId ? "进入场景" : "复制 Prompt"}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

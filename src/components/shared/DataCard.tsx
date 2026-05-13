import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type DataCardProps = {
  title: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
  className?: string;
};

export function DataCard({ title, value, hint, icon, className }: DataCardProps) {
  return (
    <article
      className={cn(
        "rounded-[22px] border border-ink-border bg-ink-surface/70 p-5 shadow-card backdrop-blur",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.18em] text-ink-muted">{title}</p>
          <p className="font-display text-3xl tracking-[-0.04em] text-ink-text">
            {value}
          </p>
        </div>
        {icon ? (
          <div className="rounded-2xl border border-accent/25 bg-accent/10 p-3 text-accent">
            {icon}
          </div>
        ) : null}
      </div>
      {hint ? <p className="mt-4 text-sm text-ink-sub">{hint}</p> : null}
    </article>
  );
}

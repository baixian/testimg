import { cn } from "@/lib/utils/cn";

type SectionHeadingProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  className?: string;
};

export function SectionHeading({
  eyebrow,
  title,
  description,
  className
}: SectionHeadingProps) {
  return (
    <div className={cn("space-y-3", className)}>
      {eyebrow ? (
        <p className="text-[11px] uppercase tracking-[0.24em] text-accent/85">
          {eyebrow}
        </p>
      ) : null}
      <div className="space-y-2">
        <h1 className="font-display text-3xl tracking-[-0.04em] text-ink-text md:text-5xl">
          {title}
        </h1>
        {description ? (
          <p className="max-w-3xl text-sm leading-7 text-ink-sub md:text-base">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

import type { ReactNode } from "react";

export default function PageHeader({ title, description, actions, tag }: { title: string; description?: ReactNode; actions?: ReactNode; tag?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {tag && <div className="mb-3">{tag}</div>}
        <h2 className="text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-[34px]">{title}</h2>
        {description && <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

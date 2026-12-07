import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Pebble from "./Pebble";

export default function EmptyState({ icon: Icon, title, children, action, pebble = true }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; pebble?: boolean }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center rounded-3xl border-2 border-dashed border-line-dashed px-6 py-16 text-center animate-in fade-in zoom-in-95 duration-300">
      {pebble ? (
        <div className="relative mb-5">
          <Pebble tone="butter" mood="calm" className="size-16 animate-float" />
          <span className="absolute -right-2 -bottom-1 inline-flex size-7 items-center justify-center rounded-full border-2 border-background bg-card text-foreground shadow-card">
            <Icon className="size-3.5" />
          </span>
        </div>
      ) : (
        <span className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl bg-sky text-sky-ink"><Icon className="size-5" /></span>
      )}
      <p className="text-xl font-bold tracking-tight">{title}</p>
      {children && <div className="mt-2 max-w-md text-[15px] leading-relaxed text-muted-foreground">{children}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

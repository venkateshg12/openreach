import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useToastStore } from "@/store/toast.store";

export default function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex items-start gap-3 rounded-2xl border bg-popover p-4 shadow-pop animate-in slide-in-from-bottom-2 fade-in">
          {t.tone === "success" ? (
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-success-ink"><CheckCircle2 className="size-4" /></span>
          ) : t.tone === "error" ? (
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-danger text-danger-ink"><XCircle className="size-4" /></span>
          ) : (
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-sky text-sky-ink"><Info className="size-4" /></span>
          )}
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-sm font-semibold">{t.title}</p>
            {t.description && <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{t.description}</p>}
          </div>
          <button onClick={() => dismiss(t.id)} className="text-muted-foreground hover:text-foreground" aria-label="Dismiss">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

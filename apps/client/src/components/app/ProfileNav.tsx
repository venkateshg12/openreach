import { useEffect, useState } from "react";
import { Check } from "lucide-react";

export interface NavSection {
  id: string;
  label: string;
  done: boolean;
  /** Optional sections show "optional" until filled and don't count towards the progress bar. */
  optional?: boolean;
}

/*
  "On this page" for the long profile form (wide screens only): how much is filled in, a tick per
  finished section, the section in view highlighted, and a click to jump to any of them.
 */
export default function ProfileNav({ sections }: { sections: NavSection[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const ids = sections.map((s) => s.id).join(",");

  useEffect(() => {
    const els = ids.split(",").map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
    // The active section is the one crossing a band near the top of the screen.
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);

  const required = sections.filter((s) => !s.optional);
  const doneCount = required.filter((s) => s.done).length;
  const pct = required.length ? Math.round((doneCount / required.length) * 100) : 0;

  const jump = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <nav aria-label="Profile sections" className="sticky top-8 hidden self-start xl:block">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">On this page</p>
      <div className="mt-3 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Profile complete">
          <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">{doneCount}/{required.length}</span>
      </div>
      <ul className="mt-4 flex flex-col gap-0.5 border-l border-border">
        {sections.map((s) => {
          const isActive = s.id === active;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => jump(s.id)}
                aria-current={isActive ? "location" : undefined}
                className={`-ml-px flex w-full cursor-pointer items-center gap-2 border-l-2 py-1.5 pr-2 pl-3 text-left text-sm transition-colors duration-150 ${isActive ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:border-input hover:text-foreground"}`}
              >
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                {s.done ? (
                  <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-success text-success-ink animate-in zoom-in-50 animation-duration-200">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                ) : (
                  s.optional && <span className="shrink-0 text-[11px] text-muted-foreground/80">optional</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

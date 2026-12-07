import type { MatchSignal } from "@repo/types";
import { SIGNAL_LABEL } from "@/lib/format";
import { Briefcase, GraduationCap, MapPin, Sparkles, Wrench, Target, Rocket, Layers, UserCheck } from "lucide-react";

const PALETTE = ["bg-butter text-butter-ink", "bg-lavender text-lavender-ink", "bg-lime text-lime-ink", "bg-pink text-pink-ink", "bg-sky text-sky-ink", "bg-peach text-peach-ink"];

export function Initials({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const tone = PALETTE[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % PALETTE.length];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${tone} ${size === "sm" ? "size-8 text-[11px]" : size === "lg" ? "size-16 text-xl" : "size-10 text-xs"}`}>
      {letters}
    </span>
  );
}

const SIGNAL_ICON: Record<string, typeof GraduationCap> = {
  same_institution: GraduationCap,
  same_employer: Briefcase,
  same_city: MapPin,
  sector_interest: Target,
  skill_overlap: Wrench,
  semantic: Sparkles,
  stage_fit: Rocket,
  role_fit: UserCheck,
  hiring: Layers,
};


export function ConnectionChip({ signal }: { signal?: MatchSignal }) {
  if (!signal) return <span className="text-muted-foreground">—</span>;
  const Icon = SIGNAL_ICON[signal.type] ?? Sparkles;
  const personal = signal.type === "same_institution" || signal.type === "same_employer";
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-xs font-medium ${personal ? "bg-lavender text-lavender-ink" : "bg-muted text-muted-foreground"}`}>
      <Icon className="size-3 shrink-0" />
      <span className="truncate">{signal.label}</span>
    </span>
  );
}

// "Same school: IIT Bombay", but not "Hiring: Hiring" or "Topic match: 40% topic match".
const signalTitle = (s: MatchSignal) => {
  const kind = SIGNAL_LABEL[s.type] ?? s.type;
  if (s.label.toLowerCase().includes(kind.toLowerCase())) return s.label.charAt(0).toUpperCase() + s.label.slice(1);
  if (kind.toLowerCase().includes(s.label.toLowerCase())) return kind;
  return `${kind}: ${s.label}`;
};

export function SignalList({ signals }: { signals: MatchSignal[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {signals.map((s, i) => {
        const Icon = SIGNAL_ICON[s.type] ?? Sparkles;
        return (
          <li key={i} className="flex items-start gap-3 rounded-2xl border bg-card px-3.5 py-3">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-lavender text-lavender-ink"><Icon className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">{signalTitle(s)}</p>
                <span className="shrink-0 rounded-full bg-success px-1.5 text-[11px] font-semibold tabular-nums text-success-ink">+{Math.round(s.weight)}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{s.evidence.user} · {s.evidence.person}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const EMAIL_TONE: Record<string, { label: string; cls: string; hint: string }> = {
  public: { label: "Published", cls: "bg-success text-success-ink", hint: "The founder or company published this address" },
  valid: { label: "Verified", cls: "bg-success text-success-ink", hint: "The mail server accepted this mailbox" },
  catch_all: { label: "Catch-all", cls: "bg-butter text-butter-ink", hint: "The domain accepts any address, so it can't be confirmed" },
  unknown: { label: "Unconfirmed", cls: "bg-muted text-muted-foreground", hint: "Found, not yet confirmed by the mail server" },
  unchecked: { label: "Likely", cls: "bg-sky text-sky-ink", hint: "Most likely pattern on a domain that receives mail" },
  no_mx: { label: "No mail server", cls: "bg-danger text-danger-ink", hint: "This domain doesn't receive email" },
  invalid: { label: "Invalid", cls: "bg-danger text-danger-ink", hint: "The mail server rejected this mailbox" },
};

export function EmailStatus({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="text-xs text-muted-foreground">—</span>;
  const tone = EMAIL_TONE[status] ?? EMAIL_TONE.unknown!;
  return (
    <span title={tone.hint} className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone.cls}`}>
      {tone.label}
    </span>
  );
}

export function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-16 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-gradient-to-r from-[#7cc9f3] to-[#0e93d8]" style={{ width: `${Math.max(4, Math.min(100, score))}%` }} />
      </div>
      <span className="w-7 text-right text-xs font-semibold tabular-nums text-foreground">{Math.round(score)}</span>
    </div>
  );
}

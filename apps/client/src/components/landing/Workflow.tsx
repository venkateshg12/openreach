import { useRef, useState, type KeyboardEvent } from "react";
import { AtSign, Briefcase, Check, CornerDownRight, FileText, Globe, GraduationCap, Link2, PenLine, Send, Users } from "lucide-react";
import { cn } from "@/lib/utils";

/*
  "How it works": the five steps of openReach, each with a small, true-to-product preview.
  Accessibility follows the WAI-ARIA tabs pattern (arrow keys, Home/End, one tab in the tab order).
  The steps never advance on their own: rotating content is easy to miss and needs a pause control.
  Below `lg` there are no tabs; every step is shown in order with its preview, so nothing is hidden.
  Example people and companies are fictional.
 */

type Tone = "butter" | "lavender" | "sky" | "lime" | "pink";

const STEPS: { id: string; title: string; blurb: string; tone: Tone; icon: typeof FileText }[] = [
  { id: "background", title: "Add your background", blurb: "Upload your CV. We read your schools, roles, skills and projects with their links, and you fix anything before it's used.", tone: "butter", icon: FileText },
  { id: "people", title: "See who you share something with", blurb: "257 founders at 114 Indian startups, ranked by what you really have in common. Every rank shows its evidence.", tone: "lavender", icon: Users },
  { id: "address", title: "Find the right address", blurb: "Published addresses first, then the format the company itself uses on its own website, then likely patterns, checked against its mail servers.", tone: "sky", icon: AtSign },
  { id: "draft", title: "Draft, then check", blurb: "A short four-part email from facts only. Code checks the length, phrasing, links and every claim; anything off is rewritten once.", tone: "lime", icon: PenLine },
  { id: "send", title: "Send and follow up", blurb: "From your own Gmail, after you approve it. Five quiet days later, a follow-up replies in the same thread. Track it all to the first call.", tone: "pink", icon: Send },
];

function StepNumber({ n, tone, active }: { n: number; tone: Tone; active: boolean }) {
  return (
    <span
      className={cn(
        "relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums transition-colors duration-300",
        !active && "bg-card text-muted-foreground ring-1 ring-border",
        active && tone === "butter" && "bg-butter-tag text-butter-ink",
        active && tone === "lavender" && "bg-lavender-tag text-lavender-ink",
        active && tone === "sky" && "bg-sky-tag text-sky-ink",
        active && tone === "lime" && "bg-lime-tag text-lime-ink",
        active && tone === "pink" && "bg-pink-tag text-pink-ink",
      )}
    >
      {n}
    </span>
  );
}

function Check1({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[11px] font-medium text-foreground shadow-card">
      <Check className="size-3 text-success-ink" /> {children}
    </span>
  );
}

/** One step's preview: a pastel tile holding a small piece of the real UI. */
function Preview({ id }: { id: string }) {
  if (id === "background")
    return (
      <div className="flex flex-col rounded-3xl bg-butter p-6 text-butter-ink sm:p-8">
        <p className="text-[13px] font-semibold opacity-80">Your background</p>
        <p className="mt-1 max-w-sm text-xl font-bold tracking-tight text-balance">Read from your CV, edited by you.</p>
        <div className="mt-6 rounded-2xl bg-card p-4 text-foreground shadow-card">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><FileText className="size-3.5" /> ananya-cv.pdf · read just now</div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-3 rounded-xl border px-3 py-2">
              <span className="inline-flex size-8 items-center justify-center rounded-lg bg-butter text-butter-ink"><GraduationCap className="size-4" /></span>
              <div><p className="text-sm font-semibold">IIT Bombay</p><p className="text-xs text-muted-foreground">B.Tech, CS · 2027</p></div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border px-3 py-2">
              <span className="inline-flex size-8 items-center justify-center rounded-lg bg-butter text-butter-ink"><Briefcase className="size-4" /></span>
              <div><p className="text-sm font-semibold">Razorpay</p><p className="text-xs text-muted-foreground">Backend intern · now</p></div>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-3 rounded-xl border px-3 py-2">
            <span className="inline-flex size-8 items-center justify-center rounded-lg bg-butter text-butter-ink"><Link2 className="size-4" /></span>
            <div className="min-w-0"><p className="text-sm font-semibold">Payloop <span className="font-normal text-muted-foreground">· project</span></p><p className="truncate font-mono text-[11px] text-muted-foreground">github.com/ananya/payloop</p></div>
          </div>
        </div>
        <p className="mt-auto pt-5 text-xs opacity-80">Anything the model reads that isn't in your CV is dropped.</p>
      </div>
    );

  if (id === "people")
    return (
      <div className="flex flex-col rounded-3xl bg-lavender p-6 text-lavender-ink sm:p-8">
        <p className="text-[13px] font-semibold opacity-80">People</p>
        <p className="mt-1 max-w-sm text-xl font-bold tracking-tight text-balance">Ranked with reasons, not magic.</p>
        <div className="mt-6 rounded-2xl bg-card p-4 text-foreground shadow-card">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-butter text-xs font-bold text-butter-ink">AM</span>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">Aarav Mehta</p><p className="text-xs text-muted-foreground">Co-founder, CTO · Ledgerline · Fintech · Bengaluru</p></div>
            <span className="text-lg font-bold tabular-nums">92</span>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            {[["Same school", "IIT Bombay", "IIT Bombay, 2014"], ["Same employer", "Razorpay, now", "Razorpay, 2016–2020"], ["Hiring", "you want backend", "backend roles open"]].map(([k, you, them]) => (
              <div key={k} className="grid grid-cols-[6.5rem_1fr_1fr] items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs">
                <span className="font-semibold">{k}</span><span className="text-muted-foreground">You: {you}</span><span className="text-muted-foreground">Them: {them}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-auto pt-5 text-xs opacity-80">Your fact next to theirs, each with its public source.</p>
      </div>
    );

  if (id === "address")
    return (
      <div className="flex flex-col rounded-3xl bg-sky p-6 text-sky-ink sm:p-8">
        <p className="text-[13px] font-semibold opacity-80">Email finding</p>
        <p className="mt-1 max-w-sm text-xl font-bold tracking-tight text-balance">The company's own format, not a blind guess.</p>
        <div className="mt-6 rounded-2xl bg-card p-4 text-foreground shadow-card">
          <div className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <Globe className="size-3.5 shrink-0" />
            <span className="truncate">ledgerline.in/privacy · Grievance Officer: Priya Nair, <span className="font-mono">priya@</span></span>
            <span className="ml-auto shrink-0 font-semibold text-foreground">→ first@</span>
          </div>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm">
            <li className="flex items-center gap-2"><span className="font-mono text-[13px]">aarav@ledgerline.in</span><span className="rounded-full bg-sky px-2 py-0.5 text-[11px] font-semibold text-sky-ink">Likely</span><span className="ml-auto text-[11px] text-muted-foreground underline decoration-dotted underline-offset-2">company format · 90%</span></li>
            <li className="flex items-center gap-2 opacity-60"><span className="font-mono text-[13px]">aarav.mehta@ledgerline.in</span><span className="ml-auto text-[11px] text-muted-foreground">pattern · 6%</span></li>
            <li className="flex items-center gap-2 opacity-60"><span className="font-mono text-[13px]">amehta@ledgerline.in</span><span className="ml-auto text-[11px] text-muted-foreground">pattern · 3%</span></li>
          </ul>
          <p className="mt-3 border-t pt-3 text-[11px] text-muted-foreground">Mail server: Google Workspace · never labelled "verified" without proof</p>
        </div>
        <p className="mt-auto pt-5 text-xs opacity-80">At most 4 public pages per company, robots.txt respected.</p>
      </div>
    );

  if (id === "draft")
    return (
      <div className="flex flex-col rounded-3xl bg-lime p-6 text-lime-ink sm:p-8">
        <p className="text-[13px] font-semibold opacity-80">Messages</p>
        <p className="mt-1 max-w-sm text-xl font-bold tracking-tight text-balance">Four short parts you'd actually sign.</p>
        <div className="mt-6 rounded-2xl bg-card p-4 text-[13px] leading-relaxed text-foreground shadow-card">
          <p className="font-semibold">Payout reconciliation at Ledgerline</p>
          <div className="mt-2 flex flex-col gap-1.5">
            {[
              ["Intro", "I'm Ananya, a final-year CS student at IIT Bombay and a backend intern at Razorpay."],
              ["Why them", "I work on payouts at Razorpay, so Ledgerline's reconciliation API is close to my daily work."],
              ["Project", "I built Payloop, a UPI bill-splitting app (github.com/ananya/payloop)."],
              ["One ask", "Would you be open to a 15-minute call about backend roles?"],
            ].map(([k, t]) => (
              <p key={k} className="border-l-2 border-lime-tag pl-2.5"><span className="mr-1.5 text-[10px] font-semibold tracking-wide text-lime-ink uppercase">{k}</span>{t}</p>
            ))}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Check1>90–130 words</Check1>
          <Check1>one question</Check1>
          <Check1>no filler phrases</Check1>
          <Check1>every fact sourced</Check1>
        </div>
      </div>
    );

  return (
    <div className="flex flex-col rounded-3xl bg-pink p-6 text-pink-ink sm:p-8">
      <p className="text-[13px] font-semibold opacity-80">Send and track</p>
      <p className="mt-1 max-w-sm text-xl font-bold tracking-tight text-balance">One conversation, from first email to first call.</p>
      <div className="mt-6 rounded-2xl bg-card p-4 text-foreground shadow-card">
        <div className="rounded-xl border px-3 py-2.5 text-xs">
          <p className="flex justify-between font-semibold"><span>Payout reconciliation at Ledgerline</span><span className="font-normal text-muted-foreground">Mon</span></p>
          <p className="mt-0.5 truncate text-muted-foreground">Hi Aarav, I'm Ananya, a final-year CS student at IIT Bombay…</p>
        </div>
        <div className="mt-2 ml-5 flex gap-2">
          <CornerDownRight className="mt-2 size-3.5 shrink-0 text-muted-foreground" />
          <div className="flex-1 rounded-xl border px-3 py-2.5 text-xs">
            <p className="flex justify-between font-semibold"><span>Re: Payout reconciliation at Ledgerline</span><span className="font-normal text-muted-foreground">Sat</span></p>
            <p className="mt-0.5 text-muted-foreground">Same thread · after five quiet days · you approve it</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-1.5 text-[11px] font-semibold">
          <span className="rounded-full bg-sky px-2 py-0.5 text-sky-ink">Contacted</span><span className="text-muted-foreground">→</span>
          <span className="rounded-full bg-butter px-2 py-0.5 text-butter-ink">Replied</span><span className="text-muted-foreground">→</span>
          <span className="rounded-full bg-lime px-2 py-0.5 text-lime-ink">Meeting set</span><span className="text-muted-foreground">→</span>
          <span className="rounded-full bg-lavender px-2 py-0.5 text-lavender-ink">Met</span>
        </div>
      </div>
      <p className="mt-auto pt-5 text-xs opacity-80">Sent from your Gmail with send-only access. In this build, every email comes to you.</p>
    </div>
  );
}

export default function Workflow() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = STEPS.length - 1;
    const next = { ArrowDown: active + 1, ArrowRight: active + 1, ArrowUp: active - 1, ArrowLeft: active - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const i = (next + STEPS.length) % STEPS.length;
    setActive(i);
    tabs.current[i]?.focus();
  };

  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-8">
      <span className="rounded-full bg-peach-tag px-2.5 py-1 text-[12px] font-semibold text-peach-ink">How it works</span>
      <h2 id="how-title" className="mt-4 max-w-2xl text-4xl leading-tight font-bold tracking-[-0.03em] text-balance">From your CV to a first call, in five steps.</h2>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">Nothing is sent without you, and nothing is said that we can't show you a source for.</p>

      {/* Wide screens: tabs on the left, the chosen step's preview on the right. */}
      <div className="mt-10 hidden items-start gap-8 lg:grid lg:grid-cols-[minmax(0,26rem)_1fr]">
        <div role="tablist" aria-orientation="vertical" aria-label="Steps" onKeyDown={onKey} className="relative flex flex-col gap-1.5">
          <span aria-hidden className="absolute top-7 bottom-7 left-[2.1rem] border-l-2 border-dashed border-line-dashed" />
          {STEPS.map((s, i) => (
            <button
              key={s.id}
              ref={(el) => { tabs.current[i] = el; }}
              id={`step-tab-${s.id}`}
              role="tab"
              aria-selected={i === active}
              aria-controls={`step-panel-${s.id}`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={cn(
                "group relative flex items-start gap-4 rounded-2xl px-4 py-3.5 text-left transition-[background-color,box-shadow] duration-300 outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                i === active ? "bg-card shadow-card" : "hover:bg-card/60",
              )}
            >
              <StepNumber n={i + 1} tone={s.tone} active={i === active} />
              <span className="min-w-0">
                <span className="flex min-h-9 items-center gap-2 text-[15px] font-semibold">
                  <s.icon className={cn("size-4 transition-colors", i === active ? "text-foreground" : "text-muted-foreground")} /> {s.title}
                </span>
                {/* Only the chosen step shows its description; it slides open (grid-rows 0fr → 1fr). */}
                <span className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-out", i === active ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                  <span className="overflow-hidden">
                    <span className="block pt-1 text-sm leading-relaxed text-muted-foreground">{s.blurb}</span>
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>

        <div
          key={STEPS[active]!.id}
          id={`step-panel-${STEPS[active]!.id}`}
          role="tabpanel"
          aria-labelledby={`step-tab-${STEPS[active]!.id}`}
          className="flex min-h-[27rem] animate-in fade-in slide-in-from-bottom-2 animation-duration-500 [&>*]:flex-1"
        >
          <Preview id={STEPS[active]!.id} />
        </div>
      </div>

      {/* Narrow screens: every step in order, each with its preview. */}
      <ol className="mt-8 flex flex-col gap-10 lg:hidden">
        {STEPS.map((s, i) => (
          <li key={s.id}>
            <div className="flex gap-3">
              <StepNumber n={i + 1} tone={s.tone} active />
              <div>
                <h3 className="text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.blurb}</p>
              </div>
            </div>
            <div className="mt-4"><Preview id={s.id} /></div>
          </li>
        ))}
      </ol>
    </section>
  );
}

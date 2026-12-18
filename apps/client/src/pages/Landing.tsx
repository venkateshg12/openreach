import { Link, Navigate } from "react-router-dom";
import { ArrowRight, CalendarDays, MailCheck, Plus, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/app/Logo";
import Pebble from "@/components/app/Pebble";
import RouteFallback from "@/components/common/RouteFallback";
import Workflow from "@/components/landing/Workflow";
import { useAuthStore } from "@/store/auth.store";

function Corner() {
  return (
    <span className="absolute right-5 bottom-5 inline-flex size-7 items-center justify-center rounded-full border border-current/25 opacity-70">
      <Plus className="size-3.5" />
    </span>
  );
}

/** A static picture of the People view, drawn in HTML so it always matches the real styles. */
function ProductMock() {
  const rows = [
    { n: "Aarav Mehta", s: "Ledgerline · Fintech", c: "Same school: IIT Bombay", t: "bg-lavender text-lavender-ink", sc: 92, a: "bg-butter text-butter-ink" },
    { n: "Priya Raman", s: "Kitepath · Devtools", c: "Both ex-Razorpay", t: "bg-lavender text-lavender-ink", sc: 87, a: "bg-pink text-pink-ink" },
    { n: "Rohan Iyer", s: "Fieldnote · SaaS", c: "Stack: TypeScript, Postgres", t: "bg-muted text-muted-foreground", sc: 74, a: "bg-sky text-sky-ink" },
    { n: "Meera Shah", s: "Tinyloop · Climate", c: "Sector you picked", t: "bg-muted text-muted-foreground", sc: 69, a: "bg-lime text-lime-ink" },
  ];
  return (
    <div className="mx-auto mt-16 max-w-4xl rounded-[28px] bg-[#1d2433] p-2.5 shadow-pop sm:p-3">
      <div className="overflow-hidden rounded-[20px] bg-background">
        <div className="flex items-center gap-1.5 border-b bg-card px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-[#ff6b5e]" /><span className="size-2.5 rounded-full bg-[#ffbe2e]" /><span className="size-2.5 rounded-full bg-[#2bc840]" />
          <span className="mx-auto rounded-lg bg-muted px-10 py-0.5 text-[11px] text-muted-foreground">openreach.app/people</span>
        </div>
        <div className="grid grid-cols-[9.5rem_1fr] text-left sm:grid-cols-[11rem_1fr]">
          <div className="hidden border-r bg-sidebar p-3 sm:block">
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-butter text-[10px] font-bold text-butter-ink">A</span>
            <p className="mt-2 text-sm font-bold">openReach</p>
            {["Home", "People", "Messages", "Pipeline", "Meetings"].map((l) => (
              <p key={l} className={`mt-1 rounded-lg px-2 py-1 text-[11px] ${l === "People" ? "bg-sidebar-accent font-medium" : "text-foreground/70"}`}>{l}</p>
            ))}
          </div>
          <div className="col-span-2 p-4 sm:col-span-1 sm:p-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-lg font-bold tracking-tight">People</p>
                <p className="text-[11px] text-muted-foreground">257 founders, ranked by what you share</p>
              </div>
              <span className="bg-cta inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"><Sparkles className="size-3" /> Draft for selected</span>
            </div>
            <div className="mt-3 overflow-hidden rounded-2xl border bg-card shadow-card">
              {rows.map((r, i) => (
                <div key={r.n} className="flex items-center gap-2.5 border-b px-3 py-2.5 last:border-0">
                  <span className="w-3 text-[10px] tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className={`inline-flex size-7 items-center justify-center rounded-full text-[10px] font-bold ${r.a}`}>{r.n.split(" ").map((w) => w[0]).join("")}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">{r.n}</p>
                    <p className="truncate text-[10px] text-muted-foreground">{r.s}</p>
                  </div>
                  <span className={`hidden rounded-full px-2 py-0.5 text-[10px] font-medium sm:inline ${r.t}`}>{r.c}</span>
                  <div className="h-1.5 w-12 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-[#7cc9f3] to-[#0e93d8]" style={{ width: `${r.sc}%` }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const user = useAuthStore((s) => s.user);
  const isBootstrapped = useAuthStore((s) => s.isBootstrapped);
  if (!isBootstrapped) return <RouteFallback />;
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-1 text-sm">
          <a href="#how" className="hidden rounded-full px-3 py-1.5 text-foreground/75 hover:text-foreground sm:inline">How it works</a>
          <a href="#why" className="hidden rounded-full px-3 py-1.5 text-foreground/75 hover:text-foreground md:inline">Why openReach</a>
          <Link to="/login" className="rounded-full px-3 py-1.5 text-foreground/75 hover:text-foreground">Sign in</Link>
          <Link to="/register" className="ml-1 rounded-full bg-foreground px-4 py-1.5 font-medium text-background hover:bg-foreground/90">Get started</Link>
        </nav>
      </header>

      <section className="relative mx-auto max-w-6xl px-6 pt-14 pb-24 text-center lg:pt-20">
        <div className="relative mx-auto flex h-24 w-56 items-end justify-center">
          <Pebble tone="pink" mood="calm" className="absolute bottom-2 left-6 size-16 -rotate-12" />
          <Pebble tone="peach" mood="grin" className="relative size-24 rotate-6" />
          <Sparkles className="absolute top-0 left-2 size-4 text-butter-tag" />
          <Sparkles className="absolute top-3 right-4 size-5 text-lavender-tag" />
        </div>
        <h1 className="mx-auto mt-8 max-w-3xl text-5xl leading-[1.02] font-bold tracking-[-0.035em] text-balance sm:text-7xl">
          Write to founders you share something with.
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
          openReach reads your CV, ranks Indian startup founders by what you really have in common, and drafts short emails that only say what's true.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Button size="lg" asChild><Link to="/register">Find my people <ArrowRight /></Link></Button>
          <Button size="lg" variant="outline" asChild><Link to="/login">I have an account</Link></Button>
        </div>
        <ProductMock />
      </section>

      <div className="mx-auto flex max-w-6xl flex-col gap-24 px-6 pb-24">
        {/* Honest numbers from the shipped data, not marketing ones. */}
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border bg-border shadow-card md:grid-cols-4">
          {[
            ["114", "Indian startups, from public sources"],
            ["257", "founders, every fact linked"],
            ["41", "addresses in the company's own format"],
            ["0", "emails to real founders in test mode"],
          ].map(([n, l], i) => (
            <div key={l} className="bg-card px-6 py-6 animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards animation-duration-500" style={{ animationDelay: `${i * 80}ms` }}>
              <dt className="sr-only">{l}</dt>
              <dd className="text-3xl font-bold tracking-tight tabular-nums">{n}</dd>
              <dd className="mt-1 text-sm text-muted-foreground">{l}</dd>
            </div>
          ))}
        </dl>

        <Workflow />

        <section id="why" aria-labelledby="why-title" className="scroll-mt-8">
          <span className="rounded-full bg-lavender-tag px-2.5 py-1 text-[12px] font-semibold text-lavender-ink">Why it's different</span>
          <h2 id="why-title" className="mt-4 max-w-2xl text-4xl leading-tight font-bold tracking-[-0.03em] text-balance">Built to be trusted by the person reading it.</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-6">
            <div className="relative min-h-64 rounded-3xl bg-lavender p-7 text-lavender-ink md:col-span-3">
              <p className="text-[13px] font-semibold opacity-80">Explainable matches</p>
              <h3 className="mt-2 max-w-xs text-2xl font-bold tracking-tight">Every rank shows its evidence.</h3>
              <div className="mt-6 flex flex-col gap-2">
                {["Same school: IIT Bombay  +40", "Both worked at Razorpay  +34", "Hiring backend engineers  +5"].map((t) => (
                  <span key={t} className="w-fit rounded-full bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-card">{t}</span>
                ))}
              </div>
              <Corner />
            </div>
            <div className="relative flex min-h-64 flex-col justify-end overflow-hidden rounded-3xl bg-sky p-7 text-sky-ink md:col-span-3">
              <Pebble tone="sky" mood="smile" className="absolute top-6 right-8 size-20 rotate-12 animate-float" />
              <p className="text-[13px] font-semibold opacity-80">Public sources only</p>
              <h3 className="mt-2 max-w-xs text-2xl font-bold tracking-tight">No LinkedIn scraping. Every fact links to where it came from.</h3>
              <Corner />
            </div>
            <div className="relative flex min-h-60 flex-col justify-end rounded-3xl bg-lime p-7 text-lime-ink md:col-span-2">
              <ShieldCheck className="absolute top-7 right-7 size-8 opacity-60" />
              <p className="text-[13px] font-semibold opacity-80">Grounding check</p>
              <h3 className="mt-2 text-xl font-bold tracking-tight">A name or number it can't back up is flagged before you send.</h3>
            </div>
            <div className="relative flex min-h-60 flex-col justify-end rounded-3xl bg-butter p-7 text-butter-ink md:col-span-2">
              <MailCheck className="absolute top-7 right-7 size-8 opacity-60" />
              <p className="text-[13px] font-semibold opacity-80">Honest confidence</p>
              <h3 className="mt-2 text-xl font-bold tracking-tight">Addresses say how they were found: published, company format or pattern.</h3>
            </div>
            <div className="relative flex min-h-60 flex-col justify-end rounded-3xl bg-pink p-7 text-pink-ink md:col-span-2">
              <CalendarDays className="absolute top-7 right-7 size-8 opacity-60" />
              <p className="text-[13px] font-semibold opacity-80">Pipeline</p>
              <h3 className="mt-2 text-xl font-bold tracking-tight">Drag from contacted to met. Calls land on a calendar.</h3>
            </div>
          </div>
        </section>

        <section className="flex flex-col items-start gap-5 rounded-3xl bg-card p-8 shadow-card sm:flex-row sm:items-center">
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-success text-success-ink"><ShieldCheck className="size-6" /></span>
          <div className="flex-1">
            <p className="text-lg font-bold">Safe by default</p>
            <p className="mt-1 text-[15px] text-muted-foreground">It starts in test mode, where every send comes to your own inbox. Real emails go from your own Gmail, only to checked addresses, with a confirmation and a daily limit.</p>
          </div>
          <Button size="lg" asChild><Link to="/register">Try it <ArrowRight /></Link></Button>
        </section>
      </div>

      <footer className="border-t py-8 text-center">
        <Logo />
        <p className="mt-2 text-xs text-muted-foreground">Open-source tools only · founder data from public sources, each fact linked</p>
        <p className="mt-2 flex justify-center gap-4 text-xs text-muted-foreground">
          <a href="/privacy.html" className="underline underline-offset-4 hover:text-foreground">Privacy policy</a>
          <a href="/terms.html" className="underline underline-offset-4 hover:text-foreground">Terms of service</a>
        </p>
      </footer>
    </div>
  );
}

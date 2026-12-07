import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Clock, Loader2, Mail, PenLine, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ActivityHeatmap from "@/components/app/ActivityHeatmap";
import Pebble from "@/components/app/Pebble";
import { Initials } from "@/components/app/PersonBits";
import { startTour } from "@/components/app/tour";
import { useDashboard } from "@/hooks/pipeline/usePipeline";
import { useCreateDrafts, useCreateFollowUp } from "@/hooks/drafts/useDraftMutations";
import { errorMessage, toast } from "@/store/toast.store";

const FUNNEL = [
  ["contacted", "Contacted"],
  ["replied", "Replied"],
  ["meeting_set", "Meeting set"],
  ["completed", "Met"],
] as const;

export default function Dashboard() {
  const navigate = useNavigate();
  const { data, isLoading } = useDashboard();
  const createDrafts = useCreateDrafts();
  const followUp = useCreateFollowUp();

  useEffect(() => {
    if (data?.hasProfile) startTour();
  }, [data?.hasProfile]);

  if (isLoading || !data) return <div className="mx-auto flex max-w-5xl flex-col gap-6"><Skeleton className="h-12 w-80" /><Skeleton className="h-36 w-full rounded-3xl" /><Skeleton className="h-64 w-full rounded-3xl" /></div>;

  if (!data.hasProfile) {
    return (
      <div className="mx-auto max-w-5xl">
        <h2 className="text-4xl font-bold tracking-[-0.03em] sm:text-[44px]">Hello there{data.name ? `, ${data.name.split(" ")[0]}` : ""} 👋</h2>
        <div className="mt-8 flex flex-col items-start gap-6 rounded-3xl bg-butter p-8 text-butter-ink sm:flex-row sm:items-center sm:p-10">
          <Pebble tone="peach" mood="grin" className="size-24 shrink-0 animate-float" />
          <div className="flex-1">
            <span className="rounded-full bg-butter-tag px-2.5 py-0.5 text-[11px] font-semibold">Step 1</span>
            <h3 className="mt-3 text-2xl font-bold tracking-tight">First, tell us about you</h3>
            <p className="mt-2 max-w-lg text-[15px] leading-relaxed opacity-85">Upload your CV and answer four questions. We'll rank every founder in the database by what you share with them.</p>
          </div>
          <Button size="lg" asChild><Link to="/profile">Add my background <ArrowRight /></Link></Button>
        </div>
      </div>
    );
  }

  const max = Math.max(1, ...FUNNEL.map(([k]) => data.funnel[k] ?? 0));
  const draftTop = () =>
    createDrafts.mutate(
      { top: 10 },
      {
        onSuccess: (r) => {
          toast.success(r.created ? `Writing ${r.created} drafts` : "Nothing new to draft", r.created ? "They'll appear in Messages in a few seconds." : "Your top people already have drafts or were contacted.");
          if (r.created) navigate("/messages");
        },
        onError: (e) => toast.error("Couldn't start drafts", errorMessage(e)),
      },
    );

  const first = data.name ? data.name.split(" ")[0] : "";
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-4xl font-bold tracking-[-0.03em] sm:text-[44px]">Hello there{first ? `, ${first}` : ""} 👋</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            {data.readyToSend.count > 0
              ? `${data.readyToSend.count} draft${data.readyToSend.count > 1 ? "s are" : " is"} ready for your review.`
              : `${data.ranked} founders are ranked for you. Start with the ten you have most in common with.`}
          </p>
        </div>
        {data.readyToSend.count > 0 ? (
          <Button size="lg" asChild><Link to="/messages"><Mail /> Review drafts</Link></Button>
        ) : (
          <Button size="lg" onClick={draftTop} disabled={createDrafts.isPending}>
            {createDrafts.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} Draft today's top 10
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-3xl bg-lime p-5 text-lime-ink transition-transform duration-200 hover:-translate-y-1 animate-in fade-in slide-in-from-bottom-3 fill-mode-backwards animation-duration-500">
          <p className="text-[13px] font-semibold">Ready to send</p>
          <p className="mt-3 text-4xl font-bold tracking-tight tabular-nums">{data.readyToSend.count}</p>
          <p className="mt-1 text-xs opacity-80">{data.generating ? `${data.generating} still being written` : "drafts awaiting review"}</p>
        </div>
        <div className="rounded-3xl bg-sky p-5 text-sky-ink transition-transform duration-200 hover:-translate-y-1 animate-in fade-in slide-in-from-bottom-3 fill-mode-backwards animation-duration-500 [animation-delay:75ms]">
          <p className="text-[13px] font-semibold">Sent today</p>
          <p className="mt-3 text-4xl font-bold tracking-tight tabular-nums">{data.sent.today}<span className="text-lg opacity-60"> / {data.sent.dailyCap}</span></p>
          <p className="mt-1 text-xs opacity-80">daily cap keeps you out of spam</p>
        </div>
        <div className="rounded-3xl bg-lavender p-5 text-lavender-ink transition-transform duration-200 hover:-translate-y-1 animate-in fade-in slide-in-from-bottom-3 fill-mode-backwards animation-duration-500 [animation-delay:150ms]">
          <p className="text-[13px] font-semibold">Sent, last 28 days</p>
          <p className="mt-3 text-4xl font-bold tracking-tight tabular-nums">{data.sent.last28Days}</p>
          <p className="mt-1 text-xs opacity-80">{data.scheduled ? `${data.scheduled} scheduled` : `${data.sent.total} all time`}</p>
        </div>
        <div className="rounded-3xl bg-pink p-5 text-pink-ink transition-transform duration-200 hover:-translate-y-1 animate-in fade-in slide-in-from-bottom-3 fill-mode-backwards animation-duration-500 [animation-delay:225ms]">
          <p className="text-[13px] font-semibold">Reply rate</p>
          <p className="mt-3 text-4xl font-bold tracking-tight tabular-nums">{Math.round(data.replyRate * 100)}%</p>
          <p className="mt-1 text-xs opacity-80">replied ÷ contacted</p>
        </div>
      </div>

      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <h3 className="text-[22px] font-bold tracking-tight">Ready to send</h3>
          <Link to="/messages" className="text-sm font-medium text-primary hover:underline">All drafts</Link>
        </div>
        {data.readyToSend.items.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-line-dashed py-9 text-center text-[15px] text-muted-foreground">No drafts waiting</div>
        ) : (
          <ul className="overflow-hidden rounded-[20px] border bg-card shadow-card">
            {data.readyToSend.items.map((d, i) => (
              <li key={d.id} className="border-b last:border-0 animate-in fade-in slide-in-from-left-2 fill-mode-backwards duration-300" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <Link to={`/messages/${d.id}`} className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-muted/60">
                  <Initials name={d.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.name} <span className="font-normal text-muted-foreground">· {d.startup}</span></p>
                    <p className="truncate text-xs text-muted-foreground">{d.subject}</p>
                  </div>
                  <span className="hidden items-center gap-1 rounded-full bg-lime px-2.5 py-1 text-xs font-semibold text-lime-ink transition-transform duration-200 group-hover:scale-105 sm:inline-flex"><PenLine className="size-3 transition-transform duration-200 group-hover:-rotate-12" /> Review</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-4 flex items-center gap-2">
          <h3 className="text-[22px] font-bold tracking-tight">Follow-ups due</h3>
          <Clock className="size-4 text-muted-foreground" />
        </div>
        {data.followUpsDue.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-line-dashed px-6 py-9 text-center text-[15px] text-muted-foreground">Nobody is due a nudge yet. We suggest one 5 days after a send with no reply.</div>
        ) : (
          <ul className="overflow-hidden rounded-[20px] border bg-card shadow-card">
            {data.followUpsDue.map((f, i) => (
              <li key={f.cardId} className="flex items-center gap-3 border-b px-5 py-3.5 last:border-0 animate-in fade-in slide-in-from-left-2 fill-mode-backwards duration-300" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <Initials name={f.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{f.name} <span className="font-normal text-muted-foreground">· {f.startup}</span></p>
                  {f.lastContactAt && <p className="text-xs text-muted-foreground">last contact {new Date(f.lastContactAt).toLocaleDateString()}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={followUp.isPending}
                  onClick={() => followUp.mutate(f.founderId, { onSuccess: (d) => navigate(`/messages/${d.id}`), onError: (e) => toast.error("Couldn't draft follow-up", errorMessage(e)) })}
                >
                  <Send /> Draft follow-up
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <section>
          <h3 className="mb-4 text-[22px] font-bold tracking-tight">Pipeline</h3>
          <div className="rounded-[20px] border bg-card p-6 shadow-card">
            <div className="flex flex-col gap-4">
              {FUNNEL.map(([k, label], i) => (
                <div key={k}>
                  <div className="mb-1.5 flex justify-between text-sm"><span className="text-muted-foreground">{label}</span><span className="font-semibold tabular-nums">{data.funnel[k] ?? 0}</span></div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full origin-left rounded-full bg-gradient-to-r from-[#7cc9f3] to-[#0e93d8] animate-bar-grow transition-[width] duration-500" style={{ width: `${((data.funnel[k] ?? 0) / max) * 100}%`, animationDelay: `${i * 80}ms` }} /></div>
                </div>
              ))}
            </div>
            <Button variant="link" className="group mt-4 px-0" asChild><Link to="/pipeline">Open pipeline <ArrowRight className="transition-transform duration-200 group-hover:translate-x-1" /></Link></Button>
          </div>
        </section>
        <section>
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-[22px] font-bold tracking-tight">Sending activity</h3>
            <span className="text-sm text-muted-foreground">last 12 weeks</span>
          </div>
          <div className="rounded-[20px] border bg-card p-6 shadow-card">
            <div className="mx-auto max-w-[26rem]"><ActivityHeatmap activity={data.activity} /></div>
          </div>
        </section>
      </div>

      {data.profileCompleteness < 80 && (
        <Link to="/profile" className="group flex items-center gap-4 rounded-3xl bg-butter p-5 text-sm text-butter-ink transition-[filter] hover:brightness-[0.98]">
          <Pebble tone="peach" className="size-10 shrink-0 animate-float" />
          <span className="flex-1">Your profile is <span className="font-bold">{data.profileCompleteness}%</span> complete. More facts mean better matches and more specific emails.</span>
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

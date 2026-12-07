import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/app/PageHeader";
import { Initials } from "@/components/app/PersonBits";
import { useMeetings } from "@/hooks/pipeline/usePipeline";

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function Meetings() {
  const { data: meetings, isLoading } = useMeetings();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });

  if (isLoading) return <Skeleton className="h-[34rem] w-full" />;

  const byDay = new Map<string, NonNullable<typeof meetings>>();
  for (const m of meetings ?? []) {
    const k = dayKey(new Date(m.meetingAt));
    byDay.set(k, [...(byDay.get(k) ?? []), m]);
  }
  const first = new Date(cursor);
  first.setDate(1 - cursor.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(first); d.setDate(first.getDate() + i); return d; });
  const today = dayKey(new Date());
  const upcoming = (meetings ?? []).filter((m) => new Date(m.meetingAt) >= new Date()).slice(0, 6);
  const shift = (n: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Meetings" tag={<span className="rounded-full bg-sky-tag px-2.5 py-1 text-[12px] font-semibold text-sky-ink">Calendar</span>} description="Calls you've booked. Set a meeting time on a pipeline card and it shows up here." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="rounded-[20px] border bg-card p-5 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-bold tracking-tight">{cursor.toLocaleDateString([], { month: "long", year: "numeric" })}</h3>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft /></Button>
              <Button variant="ghost" size="sm" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
              <Button variant="ghost" size="icon" onClick={() => shift(1)} aria-label="Next month"><ChevronRight /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-2xl border bg-border text-xs">
            {WEEKDAYS.map((w) => <div key={w} className="bg-muted px-2 py-2 text-center font-medium text-muted-foreground">{w}</div>)}
            {cells.map((d) => {
              const k = dayKey(d);
              const items = byDay.get(k) ?? [];
              const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div key={k} className={`min-h-22 bg-card p-1.5 ${inMonth ? "" : "bg-background opacity-50"}`}>
                  <span className={`inline-flex size-6 items-center justify-center rounded-full text-[11px] ${k === today ? "bg-cta font-semibold text-white" : "text-muted-foreground"}`}>{d.getDate()}</span>
                  <div className="mt-1 flex flex-col gap-1">
                    {items.map((m) => (
                      <Link key={m.id} to={`/people/${m.founderId}`} className="truncate rounded-lg bg-lavender px-1.5 py-0.5 text-[11px] font-medium text-lavender-ink hover:bg-lavender-tag">
                        {new Date(m.meetingAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} {m.person?.name}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="rounded-[20px] border bg-card p-5 shadow-card">
          <h3 className="mb-4 text-lg font-bold tracking-tight">Coming up</h3>
          {upcoming.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-line-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              <CalendarDays className="mx-auto mb-2 size-5" />
              No meetings booked. When someone says yes, drag their card to "Meeting set" in <Link to="/pipeline" className="text-primary hover:underline">Pipeline</Link>.
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {upcoming.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Initials name={m.person?.name ?? "?"} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm">{m.person?.name} <span className="text-muted-foreground">· {m.person?.startup}</span></p>
                    <p className="text-xs text-muted-foreground">{new Date(m.meetingAt).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

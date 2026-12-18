import { Briefcase, ExternalLink, GraduationCap, Globe, Link2, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { usePerson } from "@/hooks/people/usePerson";
import { useSystemStatus } from "@/hooks/system/useSystemStatus";
import { stageLabel, years } from "@/lib/format";
import { EmailStatus, Initials, SignalList } from "./PersonBits";

const host = (u: string) => {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; }
};

/** The dossier: why you match, who they are, the startup, how we found their email, and every source. */
export default function PersonProfile({ founderId, compact = false }: { founderId: string; compact?: boolean }) {
  const { data: p, isLoading, isError } = usePerson(founderId);
  const { data: status } = useSystemStatus();
  if (isLoading) return <div className="flex flex-col gap-3 p-1"><Skeleton className="h-16" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;
  if (isError || !p) return <p className="p-6 text-sm text-muted-foreground">Couldn't load this person.</p>;
  const s = p.startup;
  const bestEmail = p.emails[0];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-4">
        <Initials name={p.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-tight tracking-tight">{p.name}</h2>
          <p className="text-sm text-muted-foreground">{p.role} at <span className="text-foreground">{s.name}</span></p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {p.location && <span className="inline-flex items-center gap-1"><MapPin className="size-3" />{p.location}</span>}
            {p.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary"><Link2 className="size-3" />{l.kind}</a>
            ))}
          </div>
        </div>
        {p.match && (
          <div className="text-right">
            <p className="rounded-2xl bg-sky px-3 py-1 text-2xl font-bold tabular-nums text-sky-ink">#{p.match.rank}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">score {Math.round(p.match.score)}</p>
          </div>
        )}
      </div>

      {p.match && p.match.signals.length > 0 && (
        <section>
          <h3 className="mb-2.5 text-[13px] font-semibold text-foreground">Why you match</h3>
          <SignalList signals={p.match.signals} />
        </section>
      )}

      {p.bio && !compact && <p className="text-sm leading-relaxed text-muted-foreground">{p.bio}</p>}

      {(p.experience.length > 0 || p.education.length > 0) && (
        <section className="grid gap-4 sm:grid-cols-2">
          {p.experience.length > 0 && (
            <div>
              <h3 className="mb-2.5 text-[13px] font-semibold text-foreground">Experience</h3>
              <ul className="flex flex-col gap-2.5">
                {p.experience.map((e, i) => (
                  <li key={i} className="flex gap-2.5 text-sm">
                    <Briefcase className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    <div><p>{e.company}</p><p className="text-xs text-muted-foreground">{[e.title, years(e.startYear, e.endYear)].filter(Boolean).join(" · ")}</p></div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {p.education.length > 0 && (
            <div>
              <h3 className="mb-2.5 text-[13px] font-semibold text-foreground">Education</h3>
              <ul className="flex flex-col gap-2.5">
                {p.education.map((e, i) => (
                  <li key={i} className="flex gap-2.5 text-sm">
                    <GraduationCap className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    <div><p>{e.institution}</p><p className="text-xs text-muted-foreground">{[e.degree, e.field, years(e.startYear, e.endYear)].filter(Boolean).join(" · ")}</p></div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl bg-sidebar p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <a href={s.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium hover:text-primary">{s.name} <ExternalLink className="size-3" /></a>
            <p className="text-xs text-muted-foreground">{[s.sector, stageLabel(s.stage), s.city, s.foundedYear && `founded ${s.foundedYear}`, s.teamSize && `${s.teamSize} people`].filter(Boolean).join(" · ")}</p>
          </div>
          {s.hiring && <span className="rounded-full bg-success px-2.5 py-0.5 text-[11px] font-semibold text-success-ink">Hiring</span>}
        </div>
        <p className="mt-3 text-sm leading-relaxed">{s.description}</p>
        {s.fundingNote && <p className="mt-2 text-xs text-muted-foreground">{s.fundingNote}</p>}
        {s.techTags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">{s.techTags.map((t) => <span key={t} className="rounded-full bg-card px-2 py-0.5 text-[11px] text-muted-foreground">{t}</span>)}</div>
        )}
        {!compact && s.whyListed && (
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground"><span className="text-foreground">Why it's in our list:</span> {s.whyListed}</p>
        )}
        {p.cofounders.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Also founded by {p.cofounders.map((c) => `${c.name} (${c.role})`).join(", ")}</p>}
      </section>

      <section>
        <h3 className="mb-2.5 text-[13px] font-semibold text-foreground">Email</h3>
        {p.emails.length === 0 ? (
          <p className="text-sm text-muted-foreground">No address found yet.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {(compact ? [bestEmail!] : p.emails).map((e) => (
              <li key={e.address} className="flex items-center gap-2 text-sm">
                <span className="font-mono text-[13px]">{e.address}</span>
                <EmailStatus status={e.status} />
                <span title={e.detail ?? undefined} className="ml-auto text-[11px] text-muted-foreground">
                  {e.method === "site_format" && e.evidenceUrl ? (
                    <a href={e.evidenceUrl} target="_blank" rel="noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-primary">company format</a>
                  ) : (
                    { public_page: "published", pattern: "pattern" }[e.method] ?? e.method.replace(/_/g, " ")
                  )}
                  {e.method === "pattern" || e.method === "site_format" ? ` · ${Math.round(e.confidence * 100)}%` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
        {status?.sendMode !== "live" && <p className="mt-2 text-[11px] text-muted-foreground">Test mode: openReach never sends to this address. Your test sends go to you.</p>}
      </section>

      {!compact && (
        <section>
          <h3 className="mb-2.5 text-[13px] font-semibold text-foreground">Sources</h3>
          <ul className="flex flex-wrap gap-2">
            {[...new Set([...p.sourceUrls, ...s.sourceUrls])].map((u) => (
              <li key={u}><a href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground hover:text-primary"><Globe className="size-3" />{host(u)}</a></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

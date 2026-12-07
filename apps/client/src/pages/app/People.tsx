import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { PeopleQuery } from "@repo/types";
import { ChevronLeft, ChevronRight, Loader2, Search, Sparkles, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import PersonProfile from "@/components/app/PersonProfile";
import { ConnectionChip, EmailStatus, Initials, ScoreBar } from "@/components/app/PersonBits";
import { SIGNAL_LABEL, stageLabel } from "@/lib/format";
import { usePeople } from "@/hooks/people/usePeople";
import { useFilterOptions } from "@/hooks/people/useFilterOptions";
import { useCreateDrafts } from "@/hooks/drafts/useDraftMutations";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { errorMessage, toast } from "@/store/toast.store";
import type { PersonRow } from "@/types";

const ALL = "__all";
const LIMIT = 25;

function Filter({ value, onChange, placeholder, options }: { value?: string; onChange: (v?: string) => void; placeholder: string; options: { value: string; label: string }[] }) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
      <SelectTrigger className="h-10 w-auto min-w-32 text-sm"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function StatusTag({ row }: { row: PersonRow }) {
  if (row.pipelineStage) return <span className="rounded-full bg-pink px-2 py-0.5 text-[11px] font-semibold text-pink-ink">{row.pipelineStage.replace("_", " ")}</span>;
  if (row.draftStatus) return <span className="rounded-full bg-lime px-2 py-0.5 text-[11px] font-semibold text-lime-ink">{row.draftStatus === "sent" ? "sent" : "drafted"}</span>;
  return null;
}

export default function People() {
  const { founderId } = useParams();
  const navigate = useNavigate();
  const wide = useMediaQuery("(min-width: 1280px)");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState<Partial<PeopleQuery>>({ page: 1, limit: LIMIT });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { data, isLoading, isFetching } = usePeople(query);
  const { data: filters } = useFilterOptions();
  const createDrafts = useCreateDrafts();

  // Debounced search: typing resets to page 1 once the user pauses.
  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.q === (search || undefined) ? q : { ...q, q: search || undefined, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [search]);

  const setFilter = (k: keyof PeopleQuery, v?: string) => setQuery((q) => ({ ...q, [k]: v, page: 1 }));
  const rows = data?.rows ?? [];
  const meta = data?.meta;
  const page = query.page ?? 1;
  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / LIMIT)) : 1;
  const open = (id: string) => navigate(`/people/${id}`);
  const close = () => navigate("/people");
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const filtered = Boolean(query.q || query.sector || query.stage || query.city || query.connection || query.role);

  const draft = (input: { founderIds?: string[]; top?: number }) =>
    createDrafts.mutate(input, {
      onSuccess: (r) => {
        setSelected(new Set());
        if (!r.created) return toast.info("Nothing new to draft", "Everyone you picked already has a draft or was contacted.");
        toast.success(`Writing ${r.created} draft${r.created > 1 ? "s" : ""}`, r.skipped ? `${r.skipped} skipped: they already have one.` : "Open Messages to review them.");
        navigate("/messages");
      },
      onError: (e) => toast.error("Couldn't start drafts", errorMessage(e)),
    });

  if (!isLoading && meta?.poolSize === 0 && !filtered) {
    return (
      <EmptyState icon={Users} title="Nobody ranked yet" action={<Button asChild><Link to="/profile">Add my background</Link></Button>}>
        Save your background first. We rank every founder against it.
      </EmptyState>
    );
  }

  const table = (
    <div className="overflow-hidden rounded-[20px] border bg-card shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-9 px-3 py-3" />
              <th className="w-12 px-2 py-3 font-medium">#</th>
              <th className="px-2 py-3 font-medium">Person</th>
              <th className="px-2 py-3 font-medium">Startup</th>
              {!(wide && founderId) && <th className="hidden px-2 py-3 font-medium md:table-cell">Stage · City</th>}
              <th className="px-2 py-3 font-medium">Connection</th>
              {!(wide && founderId) && <th className="hidden px-2 py-3 font-medium lg:table-cell">Email</th>}
              {!(wide && founderId) && <th className="hidden px-2 py-3 font-medium sm:table-cell">Match</th>}
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 8 }, (_, i) => <tr key={i}><td colSpan={8} className="px-3 py-2"><Skeleton className="h-8" /></td></tr>)
              : rows.map((r, i) => (
                  <tr key={r.founderId} onClick={() => open(r.founderId)} style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }} className={`cursor-pointer border-b transition-colors last:border-0 hover:bg-muted/50 animate-in fade-in fill-mode-backwards duration-300 ${r.founderId === founderId ? "bg-sky/60" : ""}`}>
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.has(r.founderId)} onChange={() => toggle(r.founderId)} className="size-4 accent-primary" aria-label={`Select ${r.name}`} />
                    </td>
                    <td className="px-2 py-3 tabular-nums text-muted-foreground">{r.rank}</td>
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-2.5">
                        <Initials name={r.name} size="sm" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 truncate font-medium">{r.name} <StatusTag row={r} /></p>
                          <p className="truncate text-xs text-muted-foreground">{r.role}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <p className="truncate">{r.startup.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{r.startup.sector}</p>
                    </td>
                    {!(wide && founderId) && <td className="hidden px-2 py-3 text-xs text-muted-foreground md:table-cell">{stageLabel(r.startup.stage)} · {r.startup.city}</td>}
                    <td className="max-w-56 px-2 py-3"><ConnectionChip signal={r.signals[0]} /></td>
                    {!(wide && founderId) && <td className="hidden px-2 py-3 lg:table-cell"><EmailStatus status={r.email?.status} /></td>}
                    {!(wide && founderId) && <td className="hidden px-2 py-3 sm:table-cell"><ScoreBar score={r.score} /></td>}
                  </tr>
                ))}
            {!isLoading && rows.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-12 text-center text-sm text-muted-foreground">No one matches these filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {meta && meta.total > 0 && (
        <div className="flex items-center justify-between border-t px-3 py-2 text-xs text-muted-foreground">
          <span>{(page - 1) * LIMIT + 1}–{Math.min(page * LIMIT, meta.total)} of {meta.total}{isFetching && <Loader2 className="ml-2 inline size-3 animate-spin" />}</span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" disabled={page <= 1} onClick={() => setQuery((q) => ({ ...q, page: page - 1 }))} aria-label="Previous page"><ChevronLeft /></Button>
            <span className="tabular-nums">{page} / {totalPages}</span>
            <Button variant="ghost" size="icon" disabled={!meta.hasMore} onClick={() => setQuery((q) => ({ ...q, page: page + 1 }))} aria-label="Next page"><ChevronRight /></Button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[96rem]">
      <PageHeader
        title="People"
        tag={<span className="rounded-full bg-lavender-tag px-2.5 py-1 text-[12px] font-semibold text-lavender-ink">Ranked for you</span>}
        description={meta ? `${meta.poolSize} founders of Indian startups, ranked by what you share with them. Click anyone to see the evidence.` : undefined}
        actions={
          <Button onClick={() => draft({ top: 10 })} disabled={createDrafts.isPending} data-tour="draft-top">
            {createDrafts.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} Draft top 10
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, startup, connection…" className="h-10 pl-9" />
        </div>
        <Filter placeholder="All sectors" value={query.sector} onChange={(v) => setFilter("sector", v)} options={(filters?.sectors ?? []).map((s) => ({ value: s, label: s }))} />
        <Filter placeholder="All stages" value={query.stage} onChange={(v) => setFilter("stage", v)} options={(filters?.stages ?? []).map((s) => ({ value: s, label: stageLabel(s) }))} />
        <Filter placeholder="All cities" value={query.city} onChange={(v) => setFilter("city", v)} options={(filters?.cities ?? []).map((s) => ({ value: s, label: s }))} />
        <Filter placeholder="Any connection" value={query.connection} onChange={(v) => setFilter("connection", v)} options={Object.entries(SIGNAL_LABEL).map(([value, label]) => ({ value, label }))} />
        <Filter placeholder="Any role" value={query.role} onChange={(v) => setFilter("role", v)} options={["CEO", "CTO", "COO", "CPO"].map((r) => ({ value: r, label: r }))} />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setQuery({ page: 1, limit: LIMIT }); }}><X /> Clear</Button>
        )}
      </div>

      {selected.size > 0 && (
        <div className="sticky top-4 z-20 mb-3 flex items-center gap-3 rounded-2xl border border-sky-tag bg-sky px-4 py-2.5 text-sky-ink shadow-card">
          <span className="text-sm font-semibold">{selected.size} selected</span>
          <Button size="sm" onClick={() => draft({ founderIds: [...selected] })} disabled={createDrafts.isPending || selected.size > 25}>
            <Sparkles /> Draft for selected
          </Button>
          {selected.size > 25 && <span className="text-xs text-destructive">25 at a time, please</span>}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>Clear</Button>
        </div>
      )}

      {wide && founderId ? (
        <div className="grid grid-cols-[minmax(0,1fr)_30rem] gap-5">
          {table}
          <aside className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto rounded-[20px] border bg-card p-6 shadow-card">
            <div className="mb-3 flex justify-end"><Button variant="ghost" size="icon" onClick={close} aria-label="Close"><X /></Button></div>
            <PersonProfile founderId={founderId} />
            <DossierActions founderId={founderId} onDraft={() => draft({ founderIds: [founderId] })} pending={createDrafts.isPending} row={rows.find((r) => r.founderId === founderId)} />
          </aside>
        </div>
      ) : (
        <>
          {table}
          <Sheet open={Boolean(founderId)} onOpenChange={(o) => !o && close()}>
            <SheetContent side="right" className="w-full overflow-y-auto p-5 data-[side=right]:sm:max-w-xl">
              <SheetTitle className="sr-only">Person</SheetTitle>
              {founderId && <PersonProfile founderId={founderId} />}
              {founderId && <DossierActions founderId={founderId} onDraft={() => draft({ founderIds: [founderId] })} pending={createDrafts.isPending} row={rows.find((r) => r.founderId === founderId)} />}
            </SheetContent>
          </Sheet>
        </>
      )}
    </div>
  );
}

function DossierActions({ onDraft, pending, row }: { founderId: string; onDraft: () => void; pending: boolean; row?: PersonRow }) {
  return (
    <div className="sticky bottom-0 mt-6 flex gap-2 border-t bg-card pt-4">
      {row?.draftStatus ? (
        <Button className="flex-1" variant="outline" asChild><Link to="/messages">Open in Messages</Link></Button>
      ) : (
        <Button className="flex-1" onClick={onDraft} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Sparkles />} Draft an email</Button>
      )}
    </div>
  );
}

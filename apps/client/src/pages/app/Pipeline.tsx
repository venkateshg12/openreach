import { useState } from "react";
import { Link } from "react-router-dom";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { PIPELINE_STAGES, type PipelineStage } from "@repo/types";
import { CalendarDays, Clock, KanbanSquare, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import { Initials } from "@/components/app/PersonBits";
import { usePipeline, useUpdateCard } from "@/hooks/pipeline/usePipeline";
import { errorMessage, toast } from "@/store/toast.store";
import type { PipelineCard } from "@/types";

const STAGE_META: Record<PipelineStage, { label: string; dot: string; col: string }> = {
  contacted: { label: "Contacted", dot: "bg-sky-tag", col: "bg-sky text-sky-ink" },
  replied: { label: "Replied", dot: "bg-butter-tag", col: "bg-butter text-butter-ink" },
  meeting_set: { label: "Meeting set", dot: "bg-lime-tag", col: "bg-lime text-lime-ink" },
  completed: { label: "Met", dot: "bg-lavender-tag", col: "bg-lavender text-lavender-ink" },
  closed: { label: "Closed", dot: "bg-line-dashed", col: "bg-muted text-muted-foreground" },
};

const localInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const toIso = (v: string) => (v ? new Date(v).toISOString() : null);
const short = (iso: string) => new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" });

function CardEditor({ card, onClose, requireMeeting }: { card: PipelineCard; onClose: () => void; requireMeeting: boolean }) {
  const update = useUpdateCard();
  const [stage, setStage] = useState<PipelineStage>(card.stage);
  const [nextStep, setNextStep] = useState(card.nextStep ?? "");
  const [dueAt, setDueAt] = useState(localInput(card.dueAt));
  const [meetingAt, setMeetingAt] = useState(localInput(card.meetingAt));
  const [notes, setNotes] = useState(card.notes ?? "");

  const save = () =>
    update.mutate(
      { id: card.id, input: { stage, nextStep: nextStep || null, dueAt: toIso(dueAt), meetingAt: toIso(meetingAt), notes: notes || null } },
      { onSuccess: () => { toast.success("Updated"); onClose(); }, onError: (e) => toast.error("Couldn't update", errorMessage(e)) },
    );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{card.person?.name}</DialogTitle>
          <DialogDescription>{card.person?.role} · {card.person?.startup}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-1.5">
            {PIPELINE_STAGES.map((s) => (
              <button key={s} type="button" onClick={() => setStage(s)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${stage === s ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
                <span className={`size-1.5 rounded-full ${STAGE_META[s].dot}`} />{STAGE_META[s].label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-muted-foreground">Meeting {requireMeeting && <span className="text-primary">· when is it?</span>}</Label>
              <Input type="datetime-local" value={meetingAt} onChange={(e) => setMeetingAt(e.target.value)} autoFocus={requireMeeting} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-muted-foreground">Next step due</Label>
              <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Next step</Label>
            <Input value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder="Send portfolio link, follow up Thursday…" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Notes</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {card.history.length > 0 && (
            <ul className="flex flex-col gap-1 border-t pt-3 text-xs text-muted-foreground">
              {card.history.slice(-5).reverse().map((h, i) => <li key={i}>{short(h.at)} · {h.note || STAGE_META[h.stage as PipelineStage]?.label}</li>)}
            </ul>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" asChild><Link to={`/people/${card.founderId}`}>View profile</Link></Button>
          <Button onClick={save} disabled={update.isPending}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Pipeline() {
  const { data: cards, isLoading } = usePipeline();
  const update = useUpdateCard();
  const [editing, setEditing] = useState<{ card: PipelineCard; requireMeeting: boolean } | null>(null);
  const [now] = useState(() => Date.now());

  const onDragEnd = (r: DropResult) => {
    if (!r.destination || r.destination.droppableId === r.source.droppableId) return;
    const stage = r.destination.droppableId as PipelineStage;
    const card = cards?.find((c) => c.id === r.draggableId);
    if (!card) return;
    update.mutate({ id: card.id, input: { stage } }, { onError: (e) => toast.error("Couldn't move card", errorMessage(e)) });
    // A meeting needs a date to land on the calendar, so ask for it right away.
    if (stage === "meeting_set" && !card.meetingAt) setEditing({ card: { ...card, stage }, requireMeeting: true });
  };

  if (isLoading) return <Skeleton className="h-[30rem] w-full" />;
  if (!cards?.length) {
    return (
      <EmptyState icon={KanbanSquare} title="Your pipeline is empty" action={<Button asChild><Link to="/people"><Users /> Find people</Link></Button>}>
        Every email you send lands here as "Contacted". Drag cards along as people reply and book calls.
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto max-w-[96rem]">
      <PageHeader title="Pipeline" tag={<span className="rounded-full bg-pink-tag px-2.5 py-1 text-[12px] font-semibold text-pink-ink">Replies and calls</span>} description="Replies aren't read from your inbox (that needs a restricted Gmail permission), so drag a card when someone writes back." />
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="grid auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-4 xl:grid-flow-row xl:grid-cols-5">
          {PIPELINE_STAGES.map((stage) => {
            const column = cards.filter((c) => c.stage === stage);
            return (
              <Droppable droppableId={stage} key={stage}>
                {(provided, snapshot) => (
                  <div ref={provided.innerRef} {...provided.droppableProps} className={`flex min-h-[28rem] flex-col rounded-3xl p-2.5 transition-shadow ${STAGE_META[stage].col} ${snapshot.isDraggingOver ? "ring-2 ring-primary/50" : ""}`}>
                    <div className="flex items-center gap-2 px-2 pt-1 pb-3">
                      <span className={`size-2.5 rounded-full ${STAGE_META[stage].dot} ring-2 ring-white/70`} />
                      <span className="text-sm font-bold">{STAGE_META[stage].label}</span>
                      <span className="ml-auto rounded-full bg-white/70 px-2 text-xs font-semibold tabular-nums">{column.length}</span>
                    </div>
                    <div className="flex flex-1 flex-col gap-2">
                      {column.map((card, index) => (
                        <Draggable draggableId={card.id} index={index} key={card.id}>
                          {(p, s) => (
                            <div
                              ref={p.innerRef}
                              {...p.draggableProps}
                              {...p.dragHandleProps}
                              onClick={() => setEditing({ card, requireMeeting: false })}
                              className={`cursor-grab rounded-2xl bg-card p-3.5 text-sm text-foreground ${s.isDragging ? "shadow-pop ring-1 ring-primary/40" : "shadow-card hover:ring-1 hover:ring-foreground/10"}`}
                            >
                              <div className="flex items-center gap-2">
                                <Initials name={card.person?.name ?? "?"} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate font-medium">{card.person?.name}</p>
                                  <p className="truncate text-xs text-muted-foreground">{card.person?.startup}</p>
                                </div>
                              </div>
                              {card.nextStep && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">→ {card.nextStep}</p>}
                              <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                                {card.meetingAt && <span className="inline-flex items-center gap-1 rounded-full bg-lime px-2 py-0.5 font-medium text-lime-ink"><CalendarDays className="size-3" />{short(card.meetingAt)}</span>}
                                {card.dueAt && (
                                  <span className={`inline-flex items-center gap-1 ${new Date(card.dueAt).getTime() < now ? "text-destructive" : "text-muted-foreground"}`}>
                                    <Clock className="size-3" />{short(card.dueAt)}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {column.length === 0 && !snapshot.isDraggingOver && (
                        <div className="rounded-2xl border-2 border-dashed border-current/15 px-3 py-6 text-center text-xs opacity-70">Drag a card here</div>
                      )}
                      {provided.placeholder}
                    </div>
                  </div>
                )}
              </Droppable>
            );
          })}
        </div>
      </DragDropContext>
      {editing && <CardEditor key={editing.card.id} card={editing.card} requireMeeting={editing.requireMeeting} onClose={() => setEditing(null)} />}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, CalendarClock, Check, CheckCircle2, ChevronDown, ImageIcon, Inbox, Loader2, Mail, Paperclip, Save, Send, Sparkles, Trash2, Undo2 } from "lucide-react";
import { ATTACHMENT_ACCEPT, ATTACHMENT_LIMITS, ATTACHMENT_TYPES, IMAGE_ACCEPT, extensionOf, formatBytes } from "@repo/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EmptyState from "@/components/app/EmptyState";
import PersonProfile from "@/components/app/PersonProfile";
import { Initials } from "@/components/app/PersonBits";
import { AttachmentChip, UploadingChip } from "@/components/app/AttachmentChip";
import { useDrafts } from "@/hooks/drafts/useDrafts";
import { useDraft } from "@/hooks/drafts/useDraft";
import { useAddAttachments, useDeleteDraft, useRegenerateDraft, useRemoveAttachment, useSendDraft, useUnscheduleDraft, useUpdateDraft } from "@/hooks/drafts/useDraftMutations";
import { useSystemStatus } from "@/hooks/system/useSystemStatus";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { errorMessage, toast } from "@/store/toast.store";
import type { Draft } from "@/types";

// How sure we are of the founder's address, in words; live sends to the last two need the user's confirmation.
const ADDRESS_WORDS: Record<string, string> = { public: "published", valid: "verified", catch_all: "unverified (catch-all)", unknown: "unverified" };
const NEEDS_CONFIRM = new Set(["catch_all", "unknown"]);

const STATUS_TONE: Record<Draft["status"], string> = {
  generating: "bg-sky text-sky-ink",
  draft: "bg-lime text-lime-ink",
  failed: "bg-danger text-danger-ink",
  scheduled: "bg-butter text-butter-ink",
  sending: "bg-sky text-sky-ink",
  sent: "bg-success text-success-ink",
};

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "");
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
// <input type="datetime-local"> wants local time without a zone.
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function DraftList({ box, activeId }: { box: "drafts" | "outbox"; activeId?: string }) {
  const { data, isLoading } = useDrafts(box);
  if (isLoading) return <div className="flex flex-col gap-2 p-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>;
  if (!data?.length) return <p className="px-4 py-10 text-center text-sm text-muted-foreground">{box === "drafts" ? "No drafts yet. Pick people to write to on the People page." : "Nothing sent yet."}</p>;
  return (
    <ul className="flex flex-col gap-0.5 p-2">
      {data.map((d, i) => (
        <li key={d.id} className="animate-in fade-in slide-in-from-left-2 fill-mode-backwards duration-300" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
          <Link to={`/messages/${d.id}`} className={`flex gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-muted/60 ${d.id === activeId ? "bg-sky/70 hover:bg-sky/70" : ""}`}>
            <Initials name={d.person?.name ?? "?"} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium">{d.person?.name}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_TONE[d.status]} ${d.status === "generating" ? "animate-pulse" : ""}`}>
                  {d.status === "generating" ? "writing…" : d.kind === "follow_up" && d.status === "draft" ? "follow-up" : d.status}
                </span>
              </div>
              <p className="truncate text-xs text-muted-foreground">{d.person?.startup}</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs">
                <span className="truncate">{d.status === "generating" ? "…" : d.subject}</span>
                {d.attachmentCount ? (
                  <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-muted-foreground" title={`${d.attachmentCount} attachment${d.attachmentCount === 1 ? "" : "s"}`}>
                    <Paperclip className="size-3" aria-hidden />
                    {d.attachmentCount}
                  </span>
                ) : null}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function GroundingPanel({ draft }: { draft: Draft }) {
  const r = draft.checkReport ?? {};
  const unsupported = r.unsupported ?? [];
  const fabricated = r.fabricatedHistory ?? [];
  if (!unsupported.length && !fabricated.length) {
    return (
      <div className="flex items-start gap-2.5 rounded-2xl bg-success px-4 py-3 text-xs text-success-ink">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
        <p><span className="font-semibold">Every name and number is backed by a fact.</span> <span className="opacity-85">{r.method === "template" ? "Written from your template." : `Written by ${draft.modelUsed}${r.attempts && r.attempts > 1 ? ", fixed on the second try" : ""}.`}{r.editedByUser ? " Edited by you." : ""}</span></p>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-butter px-4 py-3 text-xs text-butter-ink">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-semibold">Check before sending: we can't back these up from your profile or theirs.</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {unsupported.map((u) => <span key={u} className="rounded-full bg-butter-tag px-2 py-0.5 font-medium">{u}</span>)}
          {fabricated.map((u) => <span key={u} className="rounded-full bg-danger px-2 py-0.5 font-medium text-danger-ink">claims history: "{u}"</span>)}
        </div>
      </div>
    </div>
  );
}

const WRITING_STEPS = [
  { at: 0, label: "Gathering your facts and theirs" },
  { at: 2, label: "Writing with the language model" },
  { at: 12, label: "Checking every name, number and link" },
];

/** While a draft is written in the background: the stage it's likely at and how long it has taken. */
function Writing({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.max(0, Math.round((now - Date.parse(since)) / 1000));
  const current = WRITING_STEPS.reduce((acc, s, i) => (elapsed >= s.at ? i : acc), 0);
  return (
    <div role="status" className="flex h-full flex-col items-center justify-center gap-4 p-10 text-center animate-in fade-in duration-300">
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
      <div>
        <p className="font-medium">Writing this email…</p>
        <p className="mt-1 text-xs tabular-nums text-muted-foreground">{elapsed}s · usually 5–30 seconds</p>
      </div>
      <ol className="flex flex-col gap-2 text-left text-sm">
        {WRITING_STEPS.map((s, i) => (
          <li key={s.label} className={`flex items-center gap-2 transition-colors duration-300 ${i < current ? "text-muted-foreground" : i === current ? "font-medium text-foreground" : "text-muted-foreground/50"}`}>
            {i < current ? <Check className="size-4 text-success-ink" aria-hidden /> : i === current ? <Loader2 className="size-4 animate-spin text-primary" aria-hidden /> : <span className="size-4 rounded-full border" aria-hidden />}
            {s.label}
          </li>
        ))}
      </ol>
      <p className="max-w-sm text-xs text-muted-foreground">It runs in the background, so you can leave this page and come back.</p>
    </div>
  );
}

function Editor({ id }: { id: string }) {
  const { data: draft, isLoading } = useDraft(id);
  if (isLoading || !draft) return <div className="p-6"><Skeleton className="h-80" /></div>;
  if (draft.status === "generating") return <Writing since={draft.updatedAt} />;
  // Remount when the server copy changes (save, rewrite, send), so the fields show what was stored.
  return <DraftForm key={`${draft.id}:${draft.updatedAt}:${draft.status}`} draft={draft} />;
}

/** Splits picked files into ones the server will accept and the reasons the rest can't be attached. */
const screenFiles = (files: File[], current: number) => {
  const reasons: string[] = [];
  const ok: File[] = [];
  for (const f of files) {
    if (!ATTACHMENT_TYPES[extensionOf(f.name)]) reasons.push(`"${f.name}": this file type can't be attached.`);
    else if (f.size === 0) reasons.push(`"${f.name}" is empty.`);
    else if (f.size >= ATTACHMENT_LIMITS.maxFileBytes) reasons.push(`"${f.name}" is ${formatBytes(f.size)}; each file must be under 1 MB.`);
    else if (current + ok.length >= ATTACHMENT_LIMITS.maxFiles) reasons.push(`"${f.name}": at most ${ATTACHMENT_LIMITS.maxFiles} files per email.`);
    else ok.push(f);
  }
  return { ok, reasons };
};

function DraftForm({ draft }: { draft: Draft }) {
  const navigate = useNavigate();
  const { data: status } = useSystemStatus();
  const update = useUpdateDraft();
  const regenerate = useRegenerateDraft();
  const send = useSendDraft();
  const unschedule = useUnscheduleDraft();
  const remove = useDeleteDraft();
  const addFiles = useAddAttachments();
  const removeFile = useRemoveAttachment();
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  // Live mode: the send waiting for the user's go-ahead (scheduledAt is set for a scheduled one).
  const [confirmSend, setConfirmSend] = useState<{ scheduledAt?: string } | null>(null);
  const [addressChecked, setAddressChecked] = useState(false);
  const [scheduleAt, setScheduleAt] = useState(() => localInput(new Date(Date.now() + 60 * 60_000)));
  const [uploading, setUploading] = useState<{ name: string; size: number }[]>([]);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  const attachments = draft.attachments ?? [];
  const dirty = subject !== draft.subject || body !== draft.body;
  const editable = ["draft", "failed", "scheduled"].includes(draft.status);
  const live = status?.sendMode === "live";
  // Real emails only leave from the user's own Gmail; test sends can use the app sender or a simulation.
  const gmailReady = status ? status.gmail.connected || (!live && (status.gmail.appSender || status.gmail.simulated)) : false;
  const addressStatus = draft.intendedStatus ?? null;
  const addressWords = addressStatus ? ADDRESS_WORDS[addressStatus] ?? null : null;
  const needsConfirm = Boolean(addressStatus && NEEDS_CONFIRM.has(addressStatus));
  const busy = update.isPending || send.isPending || regenerate.isPending || uploading.length > 0;
  const fileCount = attachments.length + uploading.length;
  const full = fileCount >= ATTACHMENT_LIMITS.maxFiles;
  const words = wordCount(body);

  const attach = (picked: File[]) => {
    if (!editable || picked.length === 0) return;
    const { ok, reasons } = screenFiles(picked, fileCount);
    if (reasons.length) toast.error(reasons.length === 1 ? "File not attached" : `${reasons.length} files not attached`, reasons.join(" "));
    if (!ok.length) return;
    const pending = ok.map((f) => ({ name: f.name, size: f.size }));
    setUploading((u) => [...u, ...pending]);
    addFiles.mutate(
      { draftId: draft.id, files: ok },
      {
        onError: (e) => toast.error("Couldn't attach", errorMessage(e)),
        onSettled: () => setUploading((u) => u.filter((x) => !pending.includes(x))),
      },
    );
  };

  const saveFirst = async () => {
    if (dirty) await update.mutateAsync({ id: draft.id, input: { subject, body } });
  };

  const doSend = async (scheduledAt?: string) => {
    try {
      await saveFirst();
      const confirmAddress = live && needsConfirm && addressChecked && draft.intendedTo ? draft.intendedTo : undefined;
      const r = await send.mutateAsync({ id: draft.id, input: { ...(scheduledAt ? { scheduledAt } : {}), ...(confirmAddress ? { confirmAddress } : {}) } });
      if (r.queued) toast.success("Queued", `Sends ${when(r.scheduledAt ?? null)}, to keep a gap between your emails.`);
      else if (r.status === "scheduled") toast.success("Scheduled", `Sends ${when(r.scheduledAt ?? null)}${live ? "" : ", to your own inbox"}.`);
      else if (live) toast.success("Email sent", `Delivered to ${r.sentTo}. Added to your pipeline.`);
      else toast.success("Test email sent", `Delivered to ${r.sentTo}${r.channel === "simulated" ? " (simulated: Gmail isn't connected)" : ""}. Added to your pipeline.`);
      setScheduleOpen(false);
      setConfirmSend(null);
    } catch (e) {
      toast.error("Couldn't send", errorMessage(e));
    }
  };

  // In live mode nothing leaves without a look at the real recipient first.
  const startSend = (scheduledAt?: string) => {
    if (!live) return void doSend(scheduledAt);
    setScheduleOpen(false);
    setAddressChecked(false);
    setConfirmSend(scheduledAt ? { scheduledAt } : {});
  };

  const onSave = () => update.mutate({ id: draft.id, input: { subject, body } }, { onSuccess: () => toast.success("Saved"), onError: (e) => toast.error("Couldn't save", errorMessage(e)) });

  // Drag files anywhere onto the message to attach them. Counting enter/leave on nested elements
  // flickers, so the overlay hides only when the pointer leaves the card itself.
  const dropProps = editable
    ? {
        onDragOver: (e: React.DragEvent) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        },
        onDragLeave: (e: React.DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        },
        onDrop: (e: React.DragEvent) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          setDragging(false);
          attach([...e.dataTransfer.files]);
        },
      }
    : {};

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      {draft.error && <p className="rounded-xl bg-danger px-3 py-2 text-xs text-danger-ink">{draft.error}</p>}

      <div {...dropProps} className="relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-card">
        {/* Title bar */}
        <div className="flex flex-wrap items-center gap-2 bg-muted/70 px-4 py-2.5">
          <p className="text-sm font-semibold">{draft.status === "sent" ? "Sent message" : draft.kind === "follow_up" ? "Follow-up" : "New message"}</p>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[draft.status]}`}>{draft.status}</span>
          {draft.kind === "follow_up" && (
            <span title="Sent as a reply in the first email's Gmail thread while the subject stays “Re: <first subject>”. Change the subject to send it as a new email." className="rounded-full bg-pink px-2 py-0.5 text-[11px] font-semibold text-pink-ink">
              {/^\s*re:/i.test(subject) ? "same thread" : "new thread"}
            </span>
          )}
          <span className="ml-auto text-xs text-muted-foreground">
            {draft.status === "sent" ? `Sent ${when(draft.sentAt)}` : draft.status === "scheduled" ? `Sends ${when(draft.scheduledAt)}` : dirty ? "Unsaved changes" : "Saved"}
          </span>
        </div>

        {/* To */}
        <div className="flex items-center gap-3 border-b px-4 py-2.5 text-sm">
          <span className="w-14 shrink-0 text-muted-foreground">To</span>
          <span className="min-w-0 flex-1 truncate">
            <span className="font-medium">{draft.person?.name ?? "Founder"}</span>{" "}
            {draft.intendedTo && <span className="font-mono text-[13px] text-muted-foreground">&lt;{draft.intendedTo}&gt;</span>}
          </span>
          {draft.status === "sent" ? (
            <span className="shrink-0 rounded-full bg-peach-tag px-2 py-0.5 text-[11px] font-semibold text-peach-ink">went to {draft.sentTo}</span>
          ) : live ? (
            addressWords && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${needsConfirm ? "bg-butter text-butter-ink" : "bg-success text-success-ink"}`}>{addressWords}</span>
          ) : (
            <span title="Test mode: every email is delivered to your own inbox instead." className="shrink-0 rounded-full bg-peach-tag px-2 py-0.5 text-[11px] font-semibold text-peach-ink">test: comes to you</span>
          )}
        </div>

        {/* Subject */}
        <label className="flex items-center gap-3 border-b px-4 py-2.5">
          <span className="w-14 shrink-0 text-sm text-muted-foreground">Subject</span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={!editable}
            placeholder="Subject"
            className="min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none placeholder:text-muted-foreground disabled:opacity-80"
          />
        </label>

        {/* Body */}
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            if (files.length && editable) {
              e.preventDefault();
              attach(files);
            }
          }}
          disabled={!editable}
          rows={14}
          aria-label="Message"
          placeholder="Write your message"
          className="min-h-[18rem] w-full resize-none bg-transparent px-4 py-3 text-[14.5px] leading-relaxed outline-none placeholder:text-muted-foreground disabled:opacity-80"
        />

        {/* Attachments */}
        {(attachments.length > 0 || uploading.length > 0) && (
          <div className="flex flex-wrap gap-2 px-4 pb-3">
            {attachments.map((a) => (
              <AttachmentChip
                key={a.id}
                draftId={draft.id}
                file={a}
                removing={removingId === a.id}
                onRemove={
                  editable
                    ? () => {
                        setRemovingId(a.id);
                        removeFile.mutate({ draftId: draft.id, attachmentId: a.id }, { onError: (e) => toast.error("Couldn't remove", errorMessage(e)), onSettled: () => setRemovingId(null) });
                      }
                    : undefined
                }
              />
            ))}
            {uploading.map((u, i) => <UploadingChip key={`${u.name}-${i}`} name={u.name} size={u.size} />)}
          </div>
        )}

        <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 px-4 pb-2 text-[11px] text-muted-foreground">
          <span className="whitespace-nowrap">{words} words{words > 150 ? " · founders skim; try under 130" : ""}</span>
          {editable && <span title="Drop or paste files onto the message to attach them">{fileCount}/{ATTACHMENT_LIMITS.maxFiles} files · each under 1 MB</span>}
        </div>

        {/* Toolbar */}
        {editable && (
          <div className="flex flex-wrap items-center gap-0.5 border-t px-2.5 py-2.5">
            {draft.status === "scheduled" ? (
              <Button variant="outline" className="rounded-full" onClick={() => unschedule.mutate(draft.id, { onSuccess: () => toast.info("Back to drafts"), onError: (e) => toast.error("Couldn't unschedule", errorMessage(e)) })}>
                <Undo2 /> Unschedule
              </Button>
            ) : (
              <div className="mr-1.5 flex shrink-0 items-stretch overflow-hidden rounded-full bg-cta text-primary-foreground shadow-sm" data-tour="send-test">
                <button
                  type="button"
                  onClick={() => startSend()}
                  disabled={busy || !gmailReady}
                  className="flex cursor-pointer items-center gap-2 py-2 pr-3.5 pl-4 text-sm font-semibold whitespace-nowrap transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send{!live && <span className="hidden sm:inline"> test</span>}
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" disabled={busy || !gmailReady} aria-label="More send options" className="flex cursor-pointer items-center border-l border-white/25 px-2.5 transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
                      <ChevronDown className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-44">
                    <DropdownMenuItem className="whitespace-nowrap" onSelect={() => setScheduleOpen(true)}><CalendarClock /> Schedule send</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}

            <input ref={fileInput} type="file" multiple accept={ATTACHMENT_ACCEPT} className="hidden" onChange={(e) => { attach([...(e.target.files ?? [])]); e.target.value = ""; }} />
            <input ref={imageInput} type="file" multiple accept={IMAGE_ACCEPT} className="hidden" onChange={(e) => { attach([...(e.target.files ?? [])]); e.target.value = ""; }} />
            <Button variant="ghost" size="icon" className="size-8 shrink-0 rounded-full" title={full ? `At most ${ATTACHMENT_LIMITS.maxFiles} files` : "Attach files (PDF, Word, Excel, PowerPoint, text)"} aria-label="Attach files" disabled={full} onClick={() => fileInput.current?.click()}>
              <Paperclip />
            </Button>
            <Button variant="ghost" size="icon" className="size-8 shrink-0 rounded-full" title={full ? `At most ${ATTACHMENT_LIMITS.maxFiles} files` : "Insert photo"} aria-label="Insert photo" disabled={full} onClick={() => imageInput.current?.click()}>
              <ImageIcon />
            </Button>
            <Button variant="ghost" size="icon" className="size-8 shrink-0 rounded-full" title="Rewrite with AI (keeps attachments)" aria-label="Rewrite" disabled={busy} onClick={() => regenerate.mutate(draft.id, { onError: (e) => toast.error("Couldn't regenerate", errorMessage(e)) })}>
              <Sparkles />
            </Button>
            <Button variant="ghost" size="icon" className="size-8 shrink-0 rounded-full" title="Save draft" aria-label="Save draft" disabled={!dirty || busy} onClick={onSave}>
              {update.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            </Button>

            <Button variant="ghost" size="icon" className="ml-auto size-8 shrink-0 rounded-full text-muted-foreground hover:text-destructive" title="Delete draft" aria-label="Delete draft" onClick={() => remove.mutate(draft.id, { onSuccess: () => navigate("/messages") })}>
              <Trash2 />
            </Button>
          </div>
        )}

        {dragging && (
          <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-card/90 text-sm font-medium text-primary animate-in fade-in duration-150">
            <Paperclip className="size-6" aria-hidden />
            Drop files to attach
            <span className="text-xs font-normal text-muted-foreground">Up to {ATTACHMENT_LIMITS.maxFiles} files, each under 1 MB</span>
          </div>
        )}
      </div>

      {editable && status && !status.gmail.connected && (live || !status.gmail.appSender) && (
        <p className="text-xs text-muted-foreground">
          {live ? "Real emails go out from your own Gmail, so sending is off until you connect it. " : status.gmail.simulated ? "Gmail isn't connected, so sends are simulated (logged, not delivered). " : "Gmail isn't connected, so sending is off. "}
          {status.gmail.configured && <Link to="/settings" className="text-primary hover:underline">Connect Gmail</Link>}
        </p>
      )}

      <GroundingPanel draft={draft} />

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule this send</DialogTitle>
            <DialogDescription>Tuesday to Thursday mornings get the most replies.{live ? "" : " In test mode it still comes to you."}</DialogDescription>
          </DialogHeader>
          <Input type="datetime-local" value={scheduleAt} min={localInput(new Date())} onChange={(e) => setScheduleAt(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>Cancel</Button>
            <Button onClick={() => startSend(new Date(scheduleAt).toISOString())} disabled={send.isPending || new Date(scheduleAt) <= new Date()}>Schedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmSend !== null} onOpenChange={(open) => !open && setConfirmSend(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmSend?.scheduledAt ? "Schedule" : "Send"} this email to {draft.person?.name ?? "the founder"}?</DialogTitle>
            <DialogDescription>
              It goes to a real person from {status?.gmail.email ?? "your Gmail"}{confirmSend?.scheduledAt ? `, ${when(confirmSend.scheduledAt)}` : ""}. A sent email can't be taken back.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">To</span>
            <span className="font-mono text-[13px]">{draft.intendedTo ?? "no address on file"}</span>
            {addressWords && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${needsConfirm ? "bg-butter text-butter-ink" : "bg-success text-success-ink"}`}>{addressWords}</span>}
          </div>
          {needsConfirm && (
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="checkbox" checked={addressChecked} onChange={(e) => setAddressChecked(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
              <span>This address isn't verified. I've checked that it's right.</span>
            </label>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmSend(null)}>Cancel</Button>
            <Button onClick={() => doSend(confirmSend?.scheduledAt)} disabled={send.isPending || !draft.intendedTo || (needsConfirm && !addressChecked)}>
              {send.isPending ? <Loader2 className="animate-spin" /> : <Send />} {confirmSend?.scheduledAt ? "Schedule" : "Send email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function Messages() {
  const { draftId } = useParams();
  const navigate = useNavigate();
  const wide = useMediaQuery("(min-width: 1280px)");
  // The tab follows the open draft (into Outbox once it's sent) until the user picks a tab for it.
  const [picked, setPicked] = useState<{ key: string; box: "drafts" | "outbox" } | null>(null);
  const { data: drafts } = useDrafts("drafts");
  const { data: outbox } = useDrafts("outbox");
  const { data: active } = useDraft(draftId);

  // Land on the newest draft so the editor isn't empty.
  useEffect(() => {
    if (!draftId && drafts?.length) navigate(`/messages/${drafts[0]!.id}`, { replace: true });
  }, [draftId, drafts, navigate]);
  const followKey = `${draftId}:${active?.status}`;
  const followed = active && ["scheduled", "sending", "sent"].includes(active.status) ? "outbox" : "drafts";
  const box = picked?.key === followKey ? picked.box : followed;
  const setBox = (b: "drafts" | "outbox") => setPicked({ key: followKey, box: b });

  const empty = useMemo(() => drafts !== undefined && outbox !== undefined && drafts.length === 0 && outbox.length === 0, [drafts, outbox]);
  if (empty) {
    return (
      <EmptyState icon={Inbox} title="No messages yet" action={<Button asChild><Link to="/people"><Mail /> Choose people to write to</Link></Button>}>
        Pick founders on the People page and we'll draft an email to each one from the facts you share.
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto grid h-[calc(100vh-8rem)] max-w-[96rem] grid-cols-1 overflow-hidden rounded-[20px] border bg-card shadow-card lg:h-[calc(100vh-7rem)] md:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_24rem]">
      <div className={`flex min-h-0 flex-col border-r ${draftId ? "hidden md:flex" : "flex"}`}>
        <Tabs value={box} onValueChange={(v) => setBox(v as "drafts" | "outbox")} className="border-b p-2">
          <TabsList className="w-full">
            <TabsTrigger value="drafts" className="flex-1">Drafts {drafts?.length ? `(${drafts.length})` : ""}</TabsTrigger>
            <TabsTrigger value="outbox" className="flex-1">Outbox {outbox?.length ? `(${outbox.length})` : ""}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="min-h-0 flex-1 overflow-y-auto"><DraftList box={box} activeId={draftId} /></div>
      </div>
      <div className={`min-h-0 overflow-y-auto ${draftId ? "block" : "hidden md:block"}`}>
        {draftId ? (
          <>
            <Link to="/messages" className="block px-5 pt-4 text-xs text-muted-foreground md:hidden">← All messages</Link>
            <Editor key={draftId} id={draftId} />
          </>
        ) : (
          <p className="p-10 text-center text-sm text-muted-foreground">Pick a draft.</p>
        )}
      </div>
      {wide && (
        <aside className="min-h-0 overflow-y-auto border-l bg-background/60 p-6">
          {active ? <PersonProfile founderId={active.founderId} compact /> : <p className="text-sm text-muted-foreground">The person you're writing to appears here.</p>}
        </aside>
      )}
    </div>
  );
}

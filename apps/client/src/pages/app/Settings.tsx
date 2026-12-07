import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { TEMPLATE_SLOTS, changePasswordSchema } from "@repo/types";
import { Bot, CheckCircle2, Circle, Compass, KeyRound, Loader2, Mail, ShieldCheck, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/app/PageHeader";
import { startTour } from "@/components/app/tour";
import { useConnectGmail, useDisconnectGmail, useSystemStatus } from "@/hooks/system/useSystemStatus";
import { useSaveTemplate, useTemplate } from "@/hooks/drafts/useTemplate";
import { useChangePassword } from "@/hooks/auth/useChangePassword";
import { errorMessage, toast } from "@/store/toast.store";
import type { Template } from "@/types";

const GMAIL_RESULT: Record<string, [ok: boolean, title: string, body: string]> = {
  connected: [true, "Gmail connected", "Test sends now go out from your own Gmail, to you."],
  denied: [false, "Gmail not connected", "You declined the permission. openReach only asks to send, never to read."],
  expired: [false, "That link expired", "Please try connecting again."],
  invalid: [false, "Couldn't verify that sign-in", "Please try connecting again."],
  failed: [false, "Gmail connection failed", "Google didn't return a usable token. Try again, and make sure you tick the send permission."],
};

const SLOT_HELP: Record<string, string> = {
  firstName: "their first name",
  startup: "their startup",
  connection: "the strongest thing you share, as a sentence",
  connectionShort: "the same, in a few words (good for subjects)",
  myName: "your name",
  myHeadline: "your headline",
  myBackground: "one line about your experience",
  whyThem: "why their startup, from its description",
  ask: "one short question",
  intro: "who you are and what you do now",
  project: "your most relevant project, with its link",
  signoff: "your name, GitHub and LinkedIn",
  subjectLine: "a short subject naming their company",
};

function Card({ icon: Icon, title, children, hint, iconClass }: { icon: typeof Mail; title: string; hint?: string; iconClass: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[20px] border bg-card p-6 shadow-card">
      <div className="mb-5 flex items-start gap-3.5">
        <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl ${iconClass}`}><Icon className="size-4" /></span>
        <div>
          <h3 className="text-lg font-bold tracking-tight">{title}</h3>
          {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function TemplateEditor() {
  const { data } = useTemplate();
  if (!data) return <Skeleton className="h-64" />;
  return <TemplateForm key={`${data.subject}\n${data.body}`} data={data} />;
}

function TemplateForm({ data }: { data: Template }) {
  const save = useSaveTemplate();
  const [subject, setSubject] = useState(data.subject);
  const [body, setBody] = useState(data.body);
  const insert = (slot: string) => setBody((b) => `${b}{{${slot}}}`);
  return (
    <div className="flex flex-col gap-3">
      <Input value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Subject template" />
      <Textarea rows={11} value={body} onChange={(e) => setBody(e.target.value)} className="font-mono text-[13px]" aria-label="Body template" />
      <div className="flex flex-wrap gap-1.5">
        {TEMPLATE_SLOTS.map((s) => (
          <button key={s} type="button" title={SLOT_HELP[s]} onClick={() => insert(s)} className="rounded-full border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground hover:border-primary hover:text-primary">
            {`{{${s}}}`}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{data.isDefault ? "Using the default template." : "Your custom template."} Model drafts use a fixed four-part shape; this is the fallback.</p>
        <Button disabled={save.isPending || (subject === data.subject && body === data.body)} onClick={() => save.mutate({ subject, body }, { onSuccess: () => toast.success("Template saved", "Used when no model draft passes the checks."), onError: (e) => toast.error("Couldn't save", errorMessage(e)) })}>
          Save template
        </Button>
      </div>
    </div>
  );
}

function PasswordForm() {
  const change = useChangePassword();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmNewPassword: "" });
  const submit = () => {
    const parsed = changePasswordSchema.safeParse(form);
    if (!parsed.success) return toast.error("Check the form", parsed.error.issues[0]?.message);
    change.mutate(parsed.data, {
      onSuccess: () => { toast.success("Password changed"); setForm({ currentPassword: "", newPassword: "", confirmNewPassword: "" }); },
      onError: (e) => toast.error("Couldn't change password", errorMessage(e)),
    });
  };
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {(["currentPassword", "newPassword", "confirmNewPassword"] as const).map((k) => (
        <div key={k} className="flex flex-col gap-1.5">
          <Label className="text-xs text-muted-foreground">{k === "currentPassword" ? "Current" : k === "newPassword" ? "New" : "Confirm new"}</Label>
          <Input type="password" value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
        </div>
      ))}
      <Button className="sm:col-start-3" variant="outline" onClick={submit} disabled={change.isPending}>Change password</Button>
    </div>
  );
}

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const { data: status, isLoading } = useSystemStatus();
  const connect = useConnectGmail();
  const disconnect = useDisconnectGmail();

  // The OAuth callback lands here with ?gmail=<result>.
  useEffect(() => {
    const result = params.get("gmail");
    if (!result) return;
    const [ok, title, body] = GMAIL_RESULT[result] ?? GMAIL_RESULT.failed!;
    (ok ? toast.success : toast.error)(title, body);
    setParams({}, { replace: true });
  }, [params, setParams]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader title="Settings" description="Gmail, send mode, your template and the models behind drafting." />

      <Card icon={Mail} iconClass="bg-sky text-sky-ink" title="Gmail" hint="openReach asks only for permission to send. It can't read, search or delete your mail.">
        {isLoading || !status ? <Skeleton className="h-12" /> : status.gmail.connected ? (
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-5 text-success-ink" />
            <div className="flex-1">
              <p className="text-sm">Connected as <span className="font-medium">{status.gmail.email}</span></p>
              {status.gmail.connectedAt && <p className="text-xs text-muted-foreground">since {new Date(status.gmail.connectedAt).toLocaleDateString()}</p>}
            </div>
            <Button variant="outline" onClick={() => disconnect.mutate(undefined, { onSuccess: () => toast.info("Gmail disconnected") })} disabled={disconnect.isPending}><Unplug /> Disconnect</Button>
          </div>
        ) : status.gmail.configured ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm text-muted-foreground">Not connected. {status.gmail.appSender ? "Until you connect, test sends go from the openReach sender address." : ""}</p>
            <Button onClick={() => connect.mutate(undefined, { onError: (e) => toast.error("Couldn't start Gmail sign-in", errorMessage(e)) })} disabled={connect.isPending}>
              {connect.isPending ? <Loader2 className="animate-spin" /> : <Mail />} Connect Gmail
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Gmail isn't configured on this server (no Google OAuth client). {status.gmail.appSender ? "Test sends go from the openReach sender address." : status.gmail.simulated ? "Sends are simulated in development." : ""}</p>
        )}
      </Card>

      <Card icon={ShieldCheck} iconClass="bg-success text-success-ink" title="Send mode">
        {status && (
          <div className="flex flex-col gap-2 text-sm">
            <p>
              <span className="rounded-full bg-peach-tag px-2.5 py-0.5 text-xs font-semibold text-peach-ink">{status.sendMode === "self_only" ? "Test mode" : status.sendMode}</span>
              <span className="ml-2 text-muted-foreground">Every email goes to your own address, with a banner showing the founder it was meant for. The server enforces this; the app can't switch it off.</span>
            </p>
            <p className="text-xs text-muted-foreground">Daily cap: {status.dailySendCap} sends. New Gmail senders that go past ~50 cold emails a day start landing in spam.</p>
          </div>
        )}
      </Card>

      <Card icon={KeyRound} iconClass="bg-lime text-lime-ink" title="Email template" hint="Used when no model draft passes the checks. Slots are filled only from facts we can show you.">
        <TemplateEditor />
      </Card>

      <Card icon={Bot} iconClass="bg-lavender text-lavender-ink" title="Models" hint="Tried in order. If none answer, drafts fall back to your template, so the app works with no keys at all.">
        {status && (
          <ul className="flex flex-col gap-2 text-sm">
            {status.models.map((m, i) => (
              <li key={m.provider} className="flex items-center gap-2">
                <span className="w-4 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                {m.configured ? <CheckCircle2 className="size-4 text-success-ink" /> : <Circle className="size-4 text-muted-foreground" />}
                <span className="font-medium">{m.provider}</span>
                <span className="font-mono text-xs text-muted-foreground">{m.model}</span>
                {!m.configured && <span className="ml-auto text-xs text-muted-foreground">{m.provider === "local" ? "not running" : "no key"}</span>}
              </li>
            ))}
            <li className="flex items-center gap-2">
              <span className="w-4 text-xs text-muted-foreground">{status.models.length + 1}</span>
              <CheckCircle2 className="size-4 text-success-ink" />
              <span className="font-medium">template</span>
              <span className="text-xs text-muted-foreground">always available</span>
            </li>
            <li className="mt-2 border-t pt-2 text-xs text-muted-foreground">Matching embeddings: {status.embeddings ? "on (all-MiniLM-L6-v2, runs on the server)" : "off"}</li>
          </ul>
        )}
      </Card>

      <Card icon={Compass} iconClass="bg-pink text-pink-ink" title="Guided tour">
        <Button variant="outline" onClick={() => startTour(true)}>Show me around again</Button>
      </Card>

      <Card icon={KeyRound} iconClass="bg-butter text-butter-ink" title="Password">
        <PasswordForm />
      </Card>
    </div>
  );
}

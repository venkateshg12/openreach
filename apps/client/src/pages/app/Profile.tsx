import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SECTORS, profileSchema, type Education, type Experience, type ProfileInput } from "@repo/types";
import { ClipboardPaste, FileUp, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertPopup } from "@/components/ui/alert-popup";
import PageHeader from "@/components/app/PageHeader";
import TagInput from "@/components/app/TagInput";
import Pebble from "@/components/app/Pebble";
import { useProfile } from "@/hooks/profile/useProfile";
import { useExtractProfile } from "@/hooks/profile/useExtractProfile";
import { useSaveProfile } from "@/hooks/profile/useSaveProfile";
import { errorMessage, toast } from "@/store/toast.store";
import type { Extraction, Profile as ProfileType } from "@/types";

const EMPTY: ProfileInput = {
  fullName: "", headline: "", location: "", education: [], experience: [], skills: [], interests: [],
  targetRoles: [], preferredSectors: [], preferredCities: [], stagePreference: "any", lookingFor: "",
};
const ROLE_SUGGESTIONS = ["Software engineer", "Backend engineer", "Frontend engineer", "ML engineer", "Product", "Design", "Founder's office", "Growth"];
const CITY_SUGGESTIONS = ["Bengaluru", "Hyderabad", "Mumbai", "Delhi NCR", "Pune", "Chennai", "Remote"];

const toYear = (v: string) => (v.trim() ? Number(v) || null : null);

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[20px] border bg-card p-6 shadow-card">
      <h3 className="text-lg font-bold tracking-tight">{title}</h3>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-sm font-medium">{label}</Label>
      {children}
    </div>
  );
}

const toInput = (p: ProfileType): ProfileInput => {
  const { fullName, headline, location, education, experience, skills, interests, targetRoles, preferredSectors, preferredCities, stagePreference, lookingFor } = p;
  return { fullName, headline, location, education, experience, skills, interests, targetRoles, preferredSectors, preferredCities, stagePreference, lookingFor };
};

export default function Profile() {
  const { data: saved, isLoading } = useProfile();
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  return <ProfileForm key={saved?.id ?? "new"} saved={saved ?? null} />;
}

function ProfileForm({ saved }: { saved: ProfileType | null }) {
  const navigate = useNavigate();
  const extract = useExtractProfile();
  const save = useSaveProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<ProfileInput>(() => (saved ? toInput(saved) : EMPTY));
  const [cvText, setCvText] = useState<string | undefined>();
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [editing, setEditing] = useState(Boolean(saved));
  // Set when no AI model read the CV: a popup, not a toast, so the user can't miss that fields may be wrong.
  const [basicNotice, setBasicNotice] = useState<string | null>(null);

  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const applyExtraction = (x: Extraction) => {
    setExtraction(x);
    setCvText(x.cvText);
    // A new CV replaces everything that comes from a CV, so the old CV's schools, jobs and skills can't
    // mix with the new one's projects. Your preferences (roles, sectors, cities, stage, what you're
    // looking for) aren't in a CV and stay. Name and city keep their old value only if the new CV has none.
    // Nothing is stored until Save.
    const hadBackground = form.education.length + form.experience.length + form.skills.length > 0;
    setForm((f) => {
      const p = x.profile;
      return {
        ...f,
        fullName: p.fullName || f.fullName,
        location: p.location || f.location,
        headline: p.headline ?? "",
        education: p.education ?? [],
        experience: p.experience ?? [],
        skills: p.skills ?? [],
        interests: p.interests ?? [],
      };
    });
    setEditing(true);
    const replaced = hadBackground ? " It replaced your previous CV's details; nothing is saved until you press Save." : "";
    if (x.method === "llm") {
      toast.success("Background extracted", `Read by ${x.model}. Check every field below before saving.${replaced}`);
    } else {
      setBasicNotice(`Our AI models couldn't read it just now (they may be busy), so we used a basic method. Some details may be missing or wrong. Please check every field before saving.${replaced}`);
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf") return toast.error("PDF only", "Upload your CV as a PDF, or paste its text instead.");
    extract.mutate({ file }, { onSuccess: applyExtraction, onError: (e) => toast.error("Couldn't read that CV", errorMessage(e)) });
  };

  const onSave = () => {
    const parsed = profileSchema.safeParse(form);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return toast.error("Check your profile", `${issue?.path.join(" › ") || "Field"}: ${issue?.message}`);
    }
    save.mutate(
      { profile: parsed.data, cvText },
      {
        onSuccess: (r) => {
          toast.success("Profile saved", `${r.ranked} founders re-ranked for you.`);
          navigate("/people");
        },
        onError: (e) => toast.error("Couldn't save", errorMessage(e)),
      },
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={saved ? "My background" : "Let's start with you"}
        tag={<span className="rounded-full bg-butter-tag px-2.5 py-1 text-[12px] font-semibold text-butter-ink">Your facts</span>}
        description="Everything openReach says about you in an email comes from this page. Nothing else is used, so make it accurate."
      />

      <AlertPopup
        isOpen={basicNotice !== null}
        type="warning"
        title="Please check your details"
        description={basicNotice ?? ""}
        actionLabel="Check my details"
        onClose={() => setBasicNotice(null)}
      />

      <section data-tour="cv-upload" className="mb-6 rounded-3xl bg-butter p-6 text-butter-ink sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Pebble tone="peach" mood="grin" className="size-16 shrink-0" />
          <div className="flex-1">
            <p className="text-xl font-bold tracking-tight">{saved ? "Update from a new CV" : "Upload your CV"}</p>
            <p className="mt-1 text-sm leading-relaxed opacity-85">PDF up to 5 MB. We extract your education, companies, skills and interests, then you review them.</p>
          </div>
          <div className="flex gap-2">
            <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
            <Button className="cursor-pointer" onClick={() => fileRef.current?.click()} disabled={extract.isPending}>
              {extract.isPending ? <Loader2 className="animate-spin" /> : <FileUp />} {extract.isPending ? "Reading…" : "Upload PDF"}
            </Button>
            <Button variant="outline" className="border-transparent cursor-pointer" onClick={() => setShowPaste((s) => !s)}><ClipboardPaste /> Paste text</Button>
          </div>
        </div>
        {showPaste && (
          <div className="mt-4 flex flex-col gap-2">
            <Textarea rows={7} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste your CV or LinkedIn 'About' and experience here…" />
            <Button
              className="self-end"
              disabled={paste.trim().length < 40 || extract.isPending}
              onClick={() => extract.mutate({ text: paste }, { onSuccess: (x) => { applyExtraction(x); setShowPaste(false); }, onError: (e) => toast.error("Couldn't read that", errorMessage(e)) })}
            >
              <Sparkles /> Extract
            </Button>
          </div>
        )}
        {extraction && (
          <p className="mt-4 text-xs opacity-80">
            {extraction.method === "llm"
              ? `Extracted with ${extraction.model}. Anything the model said that isn't in your CV text was dropped.`
              : "Extracted with basic pattern matching, so some details may be missing."}
          </p>
        )}
      </section>

      {!editing && !saved ? (
        <button onClick={() => setEditing(true)} className="w-full cursor-pointer rounded-2xl border-2 border-dashed border-line-dashed p-6 text-[15px] text-muted-foreground hover:border-primary hover:text-foreground">
          No CV handy? Fill it in by hand →
        </button>
      ) : (
        <div className="flex flex-col gap-5">
          <Section title="About you">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name"><Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} /></Field>
              <Field label="City"><Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Bengaluru" /></Field>
            </div>
            <Field label="One-line headline"><Input value={form.headline} onChange={(e) => set("headline", e.target.value)} placeholder="Final-year CS student at IIT Madras, ex-Razorpay intern" /></Field>
          </Section>

          <Section title="Education" hint="The college name is the strongest signal we match on, so use its full name.">
            {form.education.map((ed, i) => {
              const edit = (patch: Partial<Education>) => set("education", form.education.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="rounded-2xl border bg-background p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="truncate text-sm font-semibold">{ed.institution || `Education ${i + 1}`}</p>
                    <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => set("education", form.education.filter((_, j) => j !== i))} aria-label={`Remove ${ed.institution || "this education"}`}>
                      <Trash2 /> Remove
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-6">
                    <label className="flex flex-col gap-1.5 sm:col-span-6">
                      <span className="text-xs font-medium text-muted-foreground">College name</span>
                      <Input placeholder="Indian Institute of Technology Madras" value={ed.institution} onChange={(e) => edit({ institution: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-3">
                      <span className="text-xs font-medium text-muted-foreground">Degree</span>
                      <Input placeholder="Bachelor of Technology" value={ed.degree ?? ""} onChange={(e) => edit({ degree: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-3">
                      <span className="text-xs font-medium text-muted-foreground">Field of study</span>
                      <Input placeholder="Computer Science" value={ed.field ?? ""} onChange={(e) => edit({ field: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-medium text-muted-foreground">Location</span>
                      <Input placeholder="Chennai" value={ed.location ?? ""} onChange={(e) => edit({ location: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-medium text-muted-foreground">From (year)</span>
                      <Input placeholder="2023" inputMode="numeric" maxLength={4} value={ed.startYear ?? ""} onChange={(e) => edit({ startYear: toYear(e.target.value) })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-medium text-muted-foreground">To (year or expected)</span>
                      <Input placeholder="2027" inputMode="numeric" maxLength={4} value={ed.endYear ?? ""} onChange={(e) => edit({ endYear: toYear(e.target.value) })} />
                    </label>
                  </div>
                </div>
              );
            })}
            <Button variant="outline" size="sm" className="self-start" onClick={() => set("education", [...form.education, { institution: "", degree: "", field: "", location: "", startYear: null, endYear: null } as Education])}>
              <Plus /> Add education
            </Button>
          </Section>

          <Section title="Experience" hint="Internships count. A shared past employer is the second-strongest signal.">
            {form.experience.map((ex, i) => {
              const edit = (patch: Partial<Experience>) => set("experience", form.experience.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="rounded-2xl border bg-background p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="truncate text-sm font-semibold">{[ex.title, ex.company].filter(Boolean).join(" · ") || `Experience ${i + 1}`}</p>
                    <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => set("experience", form.experience.filter((_, j) => j !== i))} aria-label={`Remove ${ex.company || "this experience"}`}>
                      <Trash2 /> Remove
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-6">
                    <label className="flex flex-col gap-1.5 sm:col-span-3">
                      <span className="text-xs font-medium text-muted-foreground">Company name</span>
                      <Input placeholder="Razorpay" value={ex.company} onChange={(e) => edit({ company: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-3">
                      <span className="text-xs font-medium text-muted-foreground">Role</span>
                      <Input placeholder="Software Engineering Intern" value={ex.title ?? ""} onChange={(e) => edit({ title: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-medium text-muted-foreground">Location</span>
                      <Input placeholder="Bengaluru or Remote" value={ex.location ?? ""} onChange={(e) => edit({ location: e.target.value })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-medium text-muted-foreground">From (year)</span>
                      <Input placeholder="2025" inputMode="numeric" maxLength={4} value={ex.startYear ?? ""} onChange={(e) => edit({ startYear: toYear(e.target.value) })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-medium text-muted-foreground">To (year)</span>
                      <Input placeholder="Present" inputMode="numeric" maxLength={4} value={ex.endYear ?? ""} onChange={(e) => edit({ endYear: toYear(e.target.value) })} />
                    </label>
                    <label className="flex flex-col gap-1.5 sm:col-span-6">
                      <span className="text-xs font-medium text-muted-foreground">What you did <span className="font-normal">(optional)</span></span>
                      <Textarea rows={3} placeholder="Built REST APIs in Node.js for an analytics platform…" value={ex.description ?? ""} onChange={(e) => edit({ description: e.target.value })} />
                    </label>
                  </div>
                </div>
              );
            })}
            <Button variant="outline" size="sm" className="self-start" onClick={() => set("experience", [...form.experience, { company: "", title: "", location: "", startYear: null, endYear: null, description: "" } as Experience])}>
              <Plus /> Add experience
            </Button>
          </Section>

          <Section title="Skills and interests">
            <Field label="Skills and tools"><TagInput value={form.skills} onChange={(v) => set("skills", v)} placeholder="TypeScript, Postgres, PyTorch…" /></Field>
            <Field label="Topics you care about"><TagInput value={form.interests} onChange={(v) => set("interests", v)} placeholder="developer tools, payments, LLM evaluation…" /></Field>
          </Section>

          <Section title="A few questions" hint="These shape who we rank first and what the email asks for.">
            <Field label="What role are you looking for?"><TagInput value={form.targetRoles} onChange={(v) => set("targetRoles", v)} suggestions={ROLE_SUGGESTIONS} /></Field>
            <Field label="Which sectors excite you?"><TagInput value={form.preferredSectors} onChange={(v) => set("preferredSectors", v)} suggestions={SECTORS} /></Field>
            <Field label="Where would you work?"><TagInput value={form.preferredCities} onChange={(v) => set("preferredCities", v)} suggestions={CITY_SUGGESTIONS} /></Field>
            <Field label="Company stage">
              <div className="flex flex-wrap gap-2">
                {([["any", "No preference"], ["early", "Early (pre-seed to Series A)"], ["growth", "Later (Series B+)"]] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => set("stagePreference", v)} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${form.stagePreference === v ? "border-sky-tag bg-sky text-sky-ink" : "bg-card text-muted-foreground hover:text-foreground"}`}>
                    {l}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="What do you want from a conversation with a founder?">
              <Textarea rows={3} value={form.lookingFor} onChange={(e) => set("lookingFor", e.target.value)} placeholder="A 15-minute call about their backend team and whether they take interns for summer 2027." />
            </Field>
          </Section>

          <div className="sticky bottom-4 flex justify-end">
            <Button size="lg" onClick={onSave} disabled={save.isPending} className="shadow-pop">
              {save.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {saved ? "Save and re-rank" : "Find my people"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

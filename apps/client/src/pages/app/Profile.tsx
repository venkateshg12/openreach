import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LINK_PLATFORMS, PROFILE_LIMITS, SECTORS, profileSchema, type Education, type Experience, type ProfileInput, type Project } from "@repo/types";
import { CheckCircle2, ExternalLink, FileUp, Loader2, PenLine, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertPopup } from "@/components/ui/alert-popup";
import PageHeader from "@/components/app/PageHeader";
import PointsInput from "@/components/app/PointsInput";
import ProfileNav from "@/components/app/ProfileNav";
import { cleanPoints } from "@/lib/points";
import TagInput from "@/components/app/TagInput";
import Pebble from "@/components/app/Pebble";
import { useProfile } from "@/hooks/profile/useProfile";
import { useExtractProfile } from "@/hooks/profile/useExtractProfile";
import { useSaveProfile } from "@/hooks/profile/useSaveProfile";
import { useGetProfile } from "@/hooks/auth/useGetProfile";
import { errorMessage, toast } from "@/store/toast.store";
import type { Extraction, Profile as ProfileType } from "@/types";

const EMPTY: ProfileInput = {
  fullName: "", email: "", headline: "", location: "", links: [], education: [], experience: [], projects: [], achievements: [], certifications: [], skills: [], interests: [],
  targetRoles: [], preferredSectors: [], preferredCities: [], stagePreference: "any", lookingFor: "",
};
const ROLE_SUGGESTIONS = ["Software engineer", "Backend engineer", "Frontend engineer", "ML engineer", "Product", "Design", "Founder's office", "Growth"];
const CITY_SUGGESTIONS = ["Bengaluru", "Hyderabad", "Mumbai", "Delhi NCR", "Pune", "Chennai", "Remote"];

const toYear = (v: string) => (v.trim() ? Number(v) || null : null);

// An existing full name: the first word is the first name, the rest the last name.
const splitName = (full: string) => {
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first, last: rest.join(" ") };
};

// People type "github.com/me/app"; the link must be a web address to be saved.
const withScheme = (url: string) => (url.trim() && !/^https?:\/\//i.test(url.trim()) ? `https://${url.trim()}` : url.trim());

const LINK_PLACEHOLDERS: Record<string, string> = {
  Portfolio: "yourname.dev",
  LinkedIn: "linkedin.com/in/yourname",
  GitHub: "github.com/yourname",
  "X (Twitter)": "x.com/yourname",
};
const isPlatform = (label: string) => (LINK_PLATFORMS as readonly string[]).includes(label);

/** A small icon that opens the link in a new tab; hidden until the box holds something that looks like a web address. */
function OpenLink({ url, label }: { url: string; label: string }) {
  const href = withScheme(url);
  if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(href)) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={`Open ${label || "link"} in a new tab`} aria-label={`Open ${label || "link"} in a new tab`} className="inline-flex rounded p-0.5 text-muted-foreground transition-colors hover:text-primary">
      <ExternalLink className="size-3.5" />
    </a>
  );
}


const EMPTY_PROJECT: Project = { name: "", description: "", tech: [], link: "" };

function Section({ id, title, hint, children }: { id?: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 rounded-[20px] border border-border/70 bg-card p-6 shadow-card">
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
  // Profiles saved before these fields existed have null in them.
  return { fullName, email: p.email ?? "", headline, location, links: (p.links ?? []).filter((l) => l.label !== "Medium"), education, experience, projects: p.projects ?? [], achievements: p.achievements ?? [], certifications: p.certifications ?? [], skills, interests, targetRoles, preferredSectors, preferredCities, stagePreference, lookingFor };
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
  const account = useGetProfile().data?.data.user;
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<ProfileInput>(() => (saved ? toInput(saved) : { ...EMPTY, email: account?.email ?? "" }));
  // Kept apart from fullName so a space typed into either box stays in that box.
  const [name, setName] = useState(() => splitName(saved?.fullName ?? ""));
  const [cvText, setCvText] = useState<string | undefined>();
  const [editing, setEditing] = useState(Boolean(saved));
  // Most CVs have no achievements, so the section stays hidden until there is one or the user asks for it.
  const [showAchievements, setShowAchievements] = useState(false);
  const [showCertifications, setShowCertifications] = useState(false);
  // Set when no AI model read the CV, or when text in it was ignored: a popup, not a toast, so the
  // user can't miss that the fields need checking.
  const [notice, setNotice] = useState<{ title: string; lines: string[]; removed: string[]; footer: string } | null>(null);

  // What the form held when the page opened, so the save bar can say whether anything changed.
  const [baseline] = useState(() => JSON.stringify([form, name]));
  const dirty = !saved || JSON.stringify([form, name]) !== baseline;

  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  // "Enter manually" opens the form, then scrolls to it once it has rendered (the next frame).
  const enterManually = () => {
    setEditing(true);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const applyExtraction = (x: Extraction) => {
    setCvText(x.cvText);
    // A new CV replaces everything that comes from a CV, so the old CV's schools, jobs and skills can't
    // mix with the new one's projects. Your preferences (roles, sectors, cities, stage, what you're
    // looking for) aren't in a CV and stay. Name and city keep their old value only if the new CV has none.
    // Nothing is stored until Save.
    const hadBackground = form.education.length + form.experience.length + form.projects.length + form.skills.length > 0;
    const p = x.profile;
    if (p.fullName) setName(splitName(p.fullName));
    setForm((f) => ({
      ...f,
      fullName: p.fullName || f.fullName,
      email: p.email || f.email,
      // Links the CV doesn't show (one you added by hand) are kept; a link the CV does show wins.
      links: [...(p.links ?? []), ...f.links.filter((l) => !(p.links ?? []).some((n) => n.label === l.label))],
      location: p.location || f.location,
      headline: p.headline ?? "",
      education: p.education ?? [],
      experience: p.experience ?? [],
      projects: p.projects ?? [],
      achievements: p.achievements ?? [],
      certifications: p.certifications ?? [],
      skills: p.skills ?? [],
      interests: p.interests ?? [],
    }));
    setEditing(true);
    const replaced = hadBackground ? " It replaced your previous CV's details; nothing is saved until you press Save." : "";
    const removed = x.removedLines ?? [];
    if (x.method === "llm" && removed.length === 0) {
      toast.success("Background extracted", `Read by ${x.model}. Check every field below before saving.${replaced}`);
    } else {
      const lines = [
        x.method === "heuristic" && "Our AI models couldn't read it just now (they may be busy), so we used a basic method. Some details may be missing or wrong.",
        removed.length > 0 && "Some text in your CV looked like instructions to an AI, so we ignored it:",
      ].filter((l): l is string => Boolean(l));
      setNotice({
        title: removed.length > 0 ? "We ignored some text in your CV" : "Please check your details",
        lines,
        removed,
        footer: `Please check every field before saving.${replaced}`,
      });
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf") return toast.error("PDF only", "Upload your CV as a PDF, or paste its text instead.");
    extract.mutate({ file }, { onSuccess: applyExtraction, onError: (e) => toast.error("Couldn't read that CV", errorMessage(e)) });
  };

  const onSave = () => {
    // Rows left completely empty are dropped rather than reported as errors.
    const parsed = profileSchema.safeParse({
      ...form,
      fullName: [name.first, name.last].map((n) => n.trim()).filter(Boolean).join(" "),
      // Empty points (Enter pressed twice) aren't saved.
      experience: form.experience.map((e) => ({ ...e, description: cleanPoints(e.description) })),
      projects: form.projects.filter((p) => p.name.trim() || p.description?.trim() || p.link?.trim() || p.tech?.length).map((p) => ({ ...p, description: cleanPoints(p.description), link: withScheme(p.link ?? "") })),
      achievements: form.achievements.map((a) => a.trim()).filter(Boolean),
      certifications: form.certifications.map((c) => c.trim()).filter(Boolean),
      links: form.links.filter((l) => l.url.trim()).map((l) => ({ label: l.label.trim() || "Link", url: withScheme(l.url) })),
    });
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
    <div className="mx-auto max-w-3xl xl:max-w-[63rem]">
      <div className="xl:max-w-3xl">
      <PageHeader
        title={saved ? "My background" : "Let's start with you"}
        tag={<span className="rounded-full bg-butter-tag px-2.5 py-1 text-[12px] font-semibold text-butter-ink">Your facts</span>}
        description="Everything openReach says about you in an email comes from this page. Nothing else is used, so make it accurate."
      />

      <AlertPopup
        isOpen={notice !== null}
        type="warning"
        title={notice?.title ?? ""}
        description={
          notice && (
            <div className="flex flex-col gap-3">
              {notice.lines.map((l) => <p key={l}>{l}</p>)}
              {notice.removed.length > 0 && (
                <ul className="flex flex-col gap-1.5 text-left text-sm">
                  {notice.removed.slice(0, 5).map((l) => (
                    <li key={l} className="rounded-lg bg-butter/60 px-3 py-1.5 text-butter-ink break-words">{l}</li>
                  ))}
                  {notice.removed.length > 5 && <li className="text-xs">and {notice.removed.length - 5} more</li>}
                </ul>
              )}
              <p>{notice.footer}</p>
            </div>
          )
        }
        actionLabel="Check my details"
        onClose={() => setNotice(null)}
      />

      <section data-tour="cv-upload" className="mb-6 rounded-3xl bg-butter p-6 text-butter-ink sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Pebble tone="peach" mood="grin" className="size-16 shrink-0" />
          <div className="flex-1">
            <p className="text-xl font-bold tracking-tight">{saved ? "Update from a new CV" : "Upload your CV"}</p>
            <p className="mt-1 text-sm leading-relaxed opacity-85">PDF up to 5 MB. We extract your education, experience, projects and skills, then you review them. No CV? Enter your details yourself.</p>
          </div>
          <div className="flex gap-2">
            <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
            <Button className="cursor-pointer" onClick={() => fileRef.current?.click()} disabled={extract.isPending}>
              {extract.isPending ? <Loader2 className="animate-spin" /> : <FileUp />} {extract.isPending ? "Reading…" : "Upload PDF"}
            </Button>
            <Button variant="outline" className="border-transparent cursor-pointer" onClick={enterManually}><PenLine /> Enter manually</Button>
          </div>
        </div>
      </section>
      </div>

      {editing && (
        <div className="xl:grid xl:grid-cols-[minmax(0,48rem)_12rem] xl:gap-10">
        <div ref={formRef} className="flex min-w-0 scroll-mt-6 flex-col gap-5">
          <Section id="about" title="About you">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name"><Input value={name.first} onChange={(e) => setName((n) => ({ ...n, first: e.target.value }))} placeholder="Asha" autoComplete="given-name" /></Field>
              <Field label="Last name"><Input value={name.last} onChange={(e) => setName((n) => ({ ...n, last: e.target.value }))} placeholder="Rao" autoComplete="family-name" /></Field>
              <Field label="Email"><Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="asha@example.com" autoComplete="email" /></Field>
              <Field label="City"><Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Bengaluru" /></Field>
            </div>
            <Field label="One-line headline"><Input value={form.headline} onChange={(e) => set("headline", e.target.value)} placeholder="Final-year CS student at IIT Madras, ex-Razorpay intern" /></Field>
            <div className="flex flex-col gap-3">
              <div>
                <Label className="text-sm font-medium">Links</Label>
                <p className="mt-1 text-xs text-muted-foreground">Optional. Emails can point to your GitHub or LinkedIn.</p>
              </div>
              {/* Custom links sit in the same grid and look the same; only their name is editable. */}
              <div className="grid gap-3 sm:grid-cols-2">
                {LINK_PLATFORMS.map((label) => {
                  const url = form.links.find((l) => l.label === label)?.url ?? "";
                  const setUrl = (v: string) =>
                    set("links", form.links.some((l) => l.label === label) ? form.links.map((l) => (l.label === label ? { ...l, url: v } : l)) : [...form.links, { label, url: v }]);
                  return (
                    <div key={label} className="flex flex-col gap-1.5">
                      <div className="flex h-5 items-center gap-1">
                        <label htmlFor={`link-${label}`} className="text-xs font-medium text-muted-foreground">{label}</label>
                        <OpenLink url={url} label={label} />
                      </div>
                      <Input id={`link-${label}`} type="url" value={url} placeholder={LINK_PLACEHOLDERS[label]} onChange={(e) => setUrl(e.target.value)} onBlur={(e) => setUrl(withScheme(e.target.value))} />
                    </div>
                  );
                })}
                {form.links.map((l, i) => {
                  if (isPlatform(l.label)) return null;
                  const edit = (patch: Partial<typeof l>) => set("links", form.links.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                  return (
                    <div key={i} className="flex flex-col gap-1.5">
                      <div className="flex h-5 items-center gap-1">
                        <input
                          value={l.label}
                          placeholder="Name, e.g. LeetCode"
                          maxLength={40}
                          // As wide as its text, so the icons sit right after the name, as they do for GitHub.
                          style={{ width: `${Math.max(4, (l.label || "Name, e.g. LeetCode").length) + 1}ch` }}
                          onChange={(e) => edit({ label: e.target.value })}
                          aria-label="Link name"
                          className="min-w-0 rounded bg-transparent text-xs font-medium text-muted-foreground outline-none placeholder:text-muted-foreground/60 focus:text-foreground focus:ring-2 focus:ring-ring/20"
                        />
                        <OpenLink url={l.url} label={l.label} />
                        <button type="button" onClick={() => set("links", form.links.filter((_, j) => j !== i))} aria-label={`Remove ${l.label || "this link"}`} title="Remove" className="ml-auto inline-flex cursor-pointer rounded p-0.5 text-muted-foreground transition-colors hover:text-destructive">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <Input type="url" value={l.url} placeholder="leetcode.com/u/yourname" aria-label={`${l.label || "Link"} address`} onChange={(e) => edit({ url: e.target.value })} onBlur={(e) => edit({ url: withScheme(e.target.value) })} />
                    </div>
                  );
                })}
              </div>
              <Button variant="outline" size="sm" className="self-start" disabled={form.links.length >= PROFILE_LIMITS.links} onClick={() => set("links", [...form.links, { label: "", url: "" }])}>
                <Plus /> Add link
              </Button>
            </div>
          </Section>

          <Section id="education" title="Education" hint="The college name is the strongest signal we match on, so use its full name.">
            {form.education.map((ed, i) => {
              const edit = (patch: Partial<Education>) => set("education", form.education.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="rounded-2xl bg-background/80 p-4 ring-1 ring-border/60 transition-shadow duration-200 hover:ring-input animate-in fade-in slide-in-from-top-1 animation-duration-300 sm:p-5">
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

          <Section id="experience" title="Experience" hint="Internships count. A shared past employer is the second-strongest signal.">
            {form.experience.map((ex, i) => {
              const edit = (patch: Partial<Experience>) => set("experience", form.experience.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="rounded-2xl bg-background/80 p-4 ring-1 ring-border/60 transition-shadow duration-200 hover:ring-input animate-in fade-in slide-in-from-top-1 animation-duration-300 sm:p-5">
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
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">To (year)</span>
                        {/* No end year is how drafts know this is your current job, so "Present" clears it. */}
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                          <input type="checkbox" className="size-3.5 accent-primary" checked={ex.endYear == null} onChange={(e) => edit({ endYear: e.target.checked ? null : new Date().getFullYear() })} />
                          Present
                        </label>
                      </div>
                      <Input placeholder="Present" inputMode="numeric" maxLength={4} disabled={ex.endYear == null} value={ex.endYear ?? ""} onFocus={(e) => e.target.select()} onChange={(e) => edit({ endYear: toYear(e.target.value) ?? ex.endYear })} aria-label="To (year)" />
                    </div>
                    <label className="flex flex-col gap-1.5 sm:col-span-6">
                      <span className="text-xs font-medium text-muted-foreground">What you did <span className="font-normal">(optional)</span></span>
                      <PointsInput aria-label="What you did" maxLength={PROFILE_LIMITS.description} placeholder={"Built REST APIs in Node.js for an analytics platform.\nFixed frontend and backend bugs in a Scrum team."} value={ex.description ?? ""} onChange={(v) => edit({ description: v })} />
                    </label>
                  </div>
                </div>
              );
            })}
            <Button variant="outline" size="sm" className="self-start" onClick={() => set("experience", [...form.experience, { company: "", title: "", location: "", startYear: null, endYear: null, description: "" } as Experience])}>
              <Plus /> Add experience
            </Button>
          </Section>

          <Section id="projects" title="Projects" hint="Things you built. Each email mentions the one closest to the company, with its link.">
            {form.projects.map((pr, i) => {
              const edit = (patch: Partial<Project>) => set("projects", form.projects.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={i} className="rounded-2xl bg-background/80 p-4 ring-1 ring-border/60 transition-shadow duration-200 hover:ring-input animate-in fade-in slide-in-from-top-1 animation-duration-300 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="truncate text-sm font-semibold">{pr.name || `Project ${i + 1}`}</p>
                    <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => set("projects", form.projects.filter((_, j) => j !== i))} aria-label={`Remove ${pr.name || "this project"}`}>
                      <Trash2 /> Remove
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-6">
                    <label className="flex flex-col gap-1.5 sm:col-span-3">
                      <span className="text-xs font-medium text-muted-foreground">Project name</span>
                      <Input placeholder="TaskBoard" value={pr.name} onChange={(e) => edit({ name: e.target.value })} />
                    </label>
                    <div className="flex flex-col gap-1.5 sm:col-span-3">
                      <div className="flex items-center gap-1">
                        <label htmlFor={`project-link-${i}`} className="text-xs font-medium text-muted-foreground">Link <span className="font-normal">(GitHub or live site, optional)</span></label>
                        <OpenLink url={pr.link ?? ""} label={pr.name || "project"} />
                      </div>
                      <Input id={`project-link-${i}`} placeholder="github.com/you/taskboard" value={pr.link ?? ""} onChange={(e) => edit({ link: e.target.value })} onBlur={(e) => edit({ link: withScheme(e.target.value) })} />
                    </div>
                    <div className="flex flex-col gap-1.5 sm:col-span-6">
                      <span className="text-xs font-medium text-muted-foreground">Built with</span>
                      <TagInput value={pr.tech ?? []} onChange={(v) => edit({ tech: v })} placeholder="React, Express, PostgreSQL…" />
                    </div>
                    <label className="flex flex-col gap-1.5 sm:col-span-6">
                      <span className="text-xs font-medium text-muted-foreground">What it does</span>
                      <PointsInput aria-label="What it does" maxLength={PROFILE_LIMITS.description} placeholder={"A task app for small teams, with live updates.\n40 people use it at my college."} value={pr.description ?? ""} onChange={(v) => edit({ description: v })} />
                    </label>
                  </div>
                </div>
              );
            })}
            <Button variant="outline" size="sm" className="self-start" disabled={form.projects.length >= PROFILE_LIMITS.projects} onClick={() => set("projects", [...form.projects, { ...EMPTY_PROJECT }])}>
              <Plus /> Add project
            </Button>
          </Section>

          <Section id="skills" title="Skills and interests">
            <Field label="Skills and tools"><TagInput value={form.skills} onChange={(v) => set("skills", v)} placeholder="TypeScript, Postgres, PyTorch…" /></Field>
            <Field label="Topics you care about"><TagInput value={form.interests} onChange={(v) => set("interests", v)} placeholder="developer tools, payments, LLM evaluation…" /></Field>
          </Section>

          <div id="achievements" className="scroll-mt-8">
          {form.achievements.length > 0 || showAchievements ? (
            <Section title="Achievements" hint="Awards, rankings, hackathon wins. One per line.">
              {form.achievements.map((a, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={a} placeholder="Winner, Smart India Hackathon 2024" maxLength={200} onChange={(e) => set("achievements", form.achievements.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Achievement ${i + 1}`} />
                  <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" onClick={() => set("achievements", form.achievements.filter((_, j) => j !== i))} aria-label={`Remove achievement ${i + 1}`}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" className="self-start" disabled={form.achievements.length >= PROFILE_LIMITS.achievements} onClick={() => set("achievements", [...form.achievements, ""])}>
                <Plus /> Add achievement
              </Button>
            </Section>
          ) : (
            <button type="button" onClick={() => { setShowAchievements(true); set("achievements", [""]); }} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-dashed p-4 text-sm text-muted-foreground transition-colors duration-150 hover:border-primary/60 hover:bg-card hover:text-foreground">
              <Plus className="size-4" /> Add achievements (optional)
            </button>
          )}
          </div>

          <div id="certifications" className="scroll-mt-8">
          {form.certifications.length > 0 || showCertifications ? (
            <Section title="Certifications" hint="Optional. Just the name of each certificate.">
              {form.certifications.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={c} placeholder="AWS Certified Cloud Practitioner" maxLength={200} onChange={(e) => set("certifications", form.certifications.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Certification ${i + 1}`} />
                  <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" onClick={() => set("certifications", form.certifications.filter((_, j) => j !== i))} aria-label={`Remove certification ${i + 1}`}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" className="self-start" disabled={form.certifications.length >= PROFILE_LIMITS.certifications} onClick={() => set("certifications", [...form.certifications, ""])}>
                <Plus /> Add certification
              </Button>
            </Section>
          ) : (
            <button type="button" onClick={() => { setShowCertifications(true); set("certifications", [""]); }} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-dashed p-4 text-sm text-muted-foreground transition-colors duration-150 hover:border-primary/60 hover:bg-card hover:text-foreground">
              <Plus className="size-4" /> Add certifications (optional)
            </button>
          )}
          </div>

          <Section id="questions" title="A few questions" hint="These shape who we rank first and what the email asks for.">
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

          {/* The save bar follows the page and says whether there's anything to save. */}
          <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/90 py-2.5 pr-2.5 pl-4 shadow-pop backdrop-blur-md">
            <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
              {dirty ? (
                <><span className="size-2 shrink-0 rounded-full bg-butter-tag ring-4 ring-butter/60" /> <span className="truncate">{saved ? "Unsaved changes" : "Not saved yet"}</span></>
              ) : (
                <><CheckCircle2 className="size-4 shrink-0 text-success-ink" /> <span className="truncate sm:hidden">Saved</span><span className="hidden truncate sm:inline">All changes saved</span></>
              )}
            </p>
            <Button size="lg" onClick={onSave} disabled={save.isPending} className="shadow-sm">
              {save.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {saved ? <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save and re-rank</span></> : "Find my people"}
            </Button>
          </div>
        </div>
        <ProfileNav
          sections={[
            { id: "about", label: "About you", done: Boolean(name.first.trim() && form.email.trim()) },
            { id: "education", label: "Education", done: form.education.length > 0 },
            { id: "experience", label: "Experience", done: form.experience.length > 0 },
            { id: "projects", label: "Projects", done: form.projects.length > 0 },
            { id: "skills", label: "Skills and interests", done: form.skills.length > 0 },
            { id: "achievements", label: "Achievements", done: form.achievements.some((a) => a.trim()), optional: true },
            { id: "certifications", label: "Certifications", done: form.certifications.some((c) => c.trim()), optional: true },
            { id: "questions", label: "A few questions", done: form.targetRoles.length > 0 },
          ]}
        />
        </div>
      )}
    </div>
  );
}

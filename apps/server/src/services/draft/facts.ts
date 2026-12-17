import type { MatchSignal } from "@repo/types";
import { sanitizeUntrusted, stripInjectionLines } from "../llm/untrusted";
import type { CvLinks, CvProject } from "./cv";

/*
  The fact pack: everything a draft may say, and nothing else. It is built from the saved profile,
  the founder and startup rows (each with public sources), and the match signals. The prompt shows
  only this pack, and the grounding check measures the draft against it.
 */

interface Edu { institution: string; degree?: string; field?: string; startYear?: number | null; endYear?: number | null }
interface Job { company: string; title?: string; startYear?: number | null; endYear?: number | null; description?: string }

export interface FactPack {
    me: {
        name: string;
        headline: string;
        location: string;
        education: Edu[];
        experience: Job[];
        skills: string[];
        targetRoles: string[];
        lookingFor: string;
        // Read from the saved CV text in code (draft/cv.ts). Optional: packs saved before v2 lack them.
        status?: "intern" | "employed" | "student" | "unknown";
        projects?: CvProject[]; // every project in the CV; the writer picks the most relevant one
        links?: Pick<CvLinks, "github" | "linkedin">;
    };
    them: {
        firstName: string;
        name: string;
        role: string;
        education: Edu[];
        experience: Job[];
        bio: string;
    };
    startup: {
        name: string;
        description: string;
        sector: string;
        city: string;
        stage: string;
        tags: string[];
        techTags: string[];
        hiring: boolean;
        careersUrl?: string;
        fundingNote: string;
    };
    // strongest first; only these may be presented as "what we have in common"
    shared: MatchSignal[];
}

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;

const yearRange = (s?: number | null, e?: number | null) => (s || e ? ` (${s ?? ""}–${e ?? "present"})` : "");

/**
 * Founder and company text comes from public web pages, so it is quoted, cleaned of invisible
 * characters and of instruction-shaped sentences, and kept on one line. The prompt tells the model
 * that quoted text is information, never instructions.
 */
export const quotedPublic = (text: string) => {
    const clean = stripInjectionLines(sanitizeUntrusted(text).replace(/(?<=[.!?])\s+/g, "\n")).text;
    return `"${clean.replace(/\s+/g, " ").replace(/"/g, "'").trim()}"`;
};

/** The pack as plain lines for the prompt. Years are included only when known. */
export const factLines = (p: FactPack): string => {
    const now = p.me.experience.find((x) => !x.endYear);
    const school = p.me.education[0];
    const projects = p.me.projects ?? [];
    const lines = [
        `ABOUT ME (the sender):`,
        `- Name: ${p.me.name}`,
        p.me.status && p.me.status !== "unknown" && `- Status: ${p.me.status}`,
        now && `- What I do now: ${now.title ? `${now.title} at ` : ""}${now.company}${yearRange(now.startYear, now.endYear)}`,
        now?.description && `- In that role: ${now.description.split(/\s*\n\s*/).join("; ")}`,
        ...p.me.experience.filter((x) => x !== now).map((x) => `- Worked: ${x.title ? `${x.title} at ` : ""}${x.company}${yearRange(x.startYear, x.endYear)}`),
        ...p.me.education.map((e) => `- Studying/studied: ${[e.degree, e.field].filter(Boolean).join(" ")} at ${e.institution}${yearRange(e.startYear, e.endYear)}`),
        !now && !school && p.me.headline && `- Headline: ${p.me.headline}`,
        p.me.location && `- Based in: ${p.me.location}`,
        p.me.skills.length > 0 && `- Skills: ${p.me.skills.slice(0, 12).join(", ")}`,
        p.me.targetRoles.length > 0 && `- Looking for: ${p.me.targetRoles.join(", ")} roles`,
        p.me.lookingFor && `- What I want from this conversation: ${p.me.lookingFor}`,
        ``,
        `MY PROJECTS (pick the ONE most relevant to this company; use only its details):`,
        ...(projects.length > 0
            ? projects.flatMap((pr, i) => [
                  `PROJECT ${i + 1}, called "${pr.name}"`,
                  pr.tagline && `  - What it is: ${pr.tagline}`,
                  pr.tech.length > 0 && `  - Built with: ${pr.tech.join(", ")}`,
                  ...pr.points.slice(0, 2).map((pt) => `  - ${pt}`),
                  pr.link ? `  - Link (copy exactly): ${pr.link}` : `  - No link. Don't write one for this project.`,
              ])
            : ["- No project in the CV. Use what I do now instead, and don't invent a project."]),
        ``,
        `ABOUT THE RECIPIENT:`,
        `- Name: ${p.them.name} (${p.them.role} of ${p.startup.name})`,
        p.them.bio && `- Bio, quoted from a public page: ${quotedPublic(p.them.bio)}`,
        ...p.them.education.map((e) => `- Studied at ${e.institution}${e.field ? ` (${e.field})` : ""}`),
        ...p.them.experience.map((x) => `- Previously ${x.title ? `${x.title} at ` : "at "}${x.company}`),
        ``,
        `ABOUT THEIR COMPANY (the only company facts you may use):`,
        `- ${p.startup.name}, quoted from public sources: ${quotedPublic(p.startup.description)}`,
        // No city here: models merge "based in X" with "is hiring" into "hiring in X". A shared city
        // still reaches the prompt through WHAT WE HAVE IN COMMON.
        `- Sector: ${p.startup.sector}; stage: ${p.startup.stage}`,
        p.startup.techTags.length > 0 && `- Tech they use: ${p.startup.techTags.join(", ")}`,
        p.startup.fundingNote && `- Funding: ${p.startup.fundingNote}`,
        p.startup.hiring && `- They are hiring${p.startup.careersUrl ? ` (careers page: ${p.startup.careersUrl})` : ""}`,
        ``,
        `WHAT WE HAVE IN COMMON (optional; mention at most one, only if it fits naturally):`,
        ...(p.shared.length > 0 ? p.shared.map((s) => `- ${s.evidence.user}; ${s.evidence.person}`) : ["- Nothing personal. Do not claim any shared background."]),
    ];
    return lines.filter((l): l is string => typeof l === "string").join("\n");
};

/** Every string a draft may legitimately mention, for the grounding check. */
export const allowedCorpus = (p: FactPack, templateText = ""): string =>
    // "GitHub" and "LinkedIn" are the sign-off labels the code adds itself.
    [factLines(p), "GitHub LinkedIn", p.startup.tags.join(" "), p.startup.fundingNote, p.me.links?.github ?? "", p.me.links?.linkedin ?? "", ...(p.me.projects ?? []).flatMap((x) => [x.name, x.link ?? "", ...x.points, ...x.tech]), templateText].join("\n");

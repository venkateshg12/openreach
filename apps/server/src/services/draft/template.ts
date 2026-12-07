import type { MatchSignal } from "@repo/types";
import { displayName, mostRelevantProject } from "./cv";
import { firstNameOf, type FactPack } from "./facts";
import { signOff } from "./quality";

/*
  The deterministic writer: the user's template with {{slots}} filled from the fact pack. It is the
  fallback when no model answers or a model's draft fails its checks twice, so it can only ever say
  true things — every slot is a sentence built from a fact with a known source. Same shape as a model
  draft: intro → why this company → my project → one-question ask → sign-off with links.
 */

export const DEFAULT_TEMPLATE = {
    subject: "{{subjectLine}}",
    body: `Hi {{firstName}},

{{intro}}

{{whyThem}}

{{project}}

{{ask}}

{{signoff}}`,
};

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

export const connectionSentence = (signal: MatchSignal | undefined, p: FactPack): string => {
    if (!signal) return "";
    switch (signal.type) {
        case "same_institution":
            return `I saw that you also studied at ${signal.label}.`;
        case "same_employer":
            return `I noticed we both spent time at ${signal.label}.`;
        case "same_city":
            return `I'm looking at teams in ${signal.label}, and ${p.startup.name} stood out.`;
        case "sector_interest":
            return `I've been following ${p.startup.sector} closely, and ${p.startup.name} stood out.`;
        case "skill_overlap":
            return `I work with ${signal.label}, which I believe ${p.startup.name} uses too.`;
        default:
            return "";
    }
};

export const connectionShort = (signal: MatchSignal | undefined, p: FactPack) => {
    if (signal?.type === "same_institution") return `Fellow ${signal.label} alum`;
    if (signal?.type === "same_employer") return `Ex-${signal.label}`;
    return p.me.targetRoles[0] ? `${p.me.targetRoles[0]}` : p.me.name;
};

const lowerFirst = (s: string) => (s && !/^[A-Z]{2}/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);

// "final-year student …" → "a final-year student …"; leaves "a/an/the …" and verb phrases alone.
const withArticle = (s: string) => (/^(a|an|the|currently|working|building|studying|learning|my)\b/i.test(s) ? s : `${article(s)} ${s}`);

export const whyThemSentence = (p: FactPack) => {
    // Descriptions in the database are often noun phrases ("AI-powered mentor for…"), so they are
    // quoted after a colon rather than forced into a sentence that might read wrongly.
    const description = p.startup.description.replace(/\s+/g, " ").trim().replace(/\.$/, "");
    const what = description.toLowerCase().startsWith(p.startup.name.toLowerCase())
        ? description.slice(p.startup.name.length).replace(/^[\s:,–-]+/, "")
        : description;
    const hiring = p.startup.hiring ? ` I also saw that ${p.startup.name} is hiring${p.startup.careersUrl ? ` (${p.startup.careersUrl.replace(/^https?:\/\/(www\.)?/, "")})` : ""}.` : "";
    return `What drew me to ${p.startup.name}: ${what ? what[0]!.toUpperCase() + what.slice(1) : p.startup.sector}.${hiring}`;
};

const wantsInternship = (p: FactPack) => p.me.status === "student" || p.me.status === "intern";

export const askSentence = (p: FactPack) => {
    if (wantsInternship(p)) return `Would you consider me for an engineering internship at ${p.startup.name}?`;
    const role = p.me.targetRoles[0];
    return role ? `Would you be open to a short call about ${article(role)} ${role.toLowerCase()} role at ${p.startup.name}?` : `Would you be open to a short call about engineering at ${p.startup.name}?`;
};

/** "I'm Name, a Title at Company." from the current role; else study; else the headline. */
export const introSentence = (p: FactPack) => {
    const name = displayName(p.me.name);
    const now = p.me.experience.find((x) => !x.endYear);
    const school = p.me.education[0];
    const study = school ? `${[school.degree, school.field].filter(Boolean).join(" in ") || "a student"} student at ${school.institution}` : "";
    if (now) return `I'm ${name}, ${now.title ? `${article(now.title)} ${now.title} at ` : "working at "}${now.company}${study && p.me.status === "intern" ? `, and a ${study}` : ""}.`;
    if (study) return `I'm ${name}, a ${study}.`;
    return `I'm ${name}${p.me.headline ? `, ${withArticle(lowerFirst(p.me.headline))}` : ""}.`;
};

export const projectSentence = (p: FactPack) => {
    const pr = mostRelevantProject(p.me.projects ?? [], [p.startup.description, p.startup.sector, ...p.startup.tags, ...p.startup.techTags].join(" "));
    if (!pr) return "";
    const what = pr.tagline ? `, ${article(pr.tagline)} ${lowerFirst(pr.tagline)}` : "";
    const link = pr.link ? ` (${pr.link})` : "";
    const detail = pr.points[0] ? ` ${pr.points[0].replace(/\.$/, "")}${link}.` : link ? ` See ${pr.link}.` : "";
    return `The closest thing I've built is ${pr.name}${what}.${detail}`;
};

export const slotValues = (p: FactPack): Record<string, string> => {
    const top = p.shared.find((s) => ["same_institution", "same_employer", "same_city", "sector_interest", "skill_overlap"].includes(s.type));
    const latest = p.me.experience[0];
    const school = p.me.education[0];
    return {
        firstName: p.them.firstName || firstNameOf(p.them.name),
        startup: p.startup.name,
        connection: connectionSentence(top, p),
        connectionShort: connectionShort(top, p),
        myName: displayName(p.me.name),
        myHeadline: p.me.headline ? withArticle(lowerFirst(p.me.headline)) : school ? `a ${school.degree || "student"} at ${school.institution}` : "reaching out",
        myBackground: latest ? `Most recently I was ${latest.title ? `${article(latest.title)} ${latest.title} ` : ""}at ${latest.company}.` : "",
        whyThem: whyThemSentence(p),
        ask: askSentence(p),
        intro: introSentence(p),
        project: projectSentence(p),
        signoff: signOff(p),
        subjectLine: wantsInternship(p) ? `Engineering internship at ${p.startup.name}` : `${p.me.targetRoles[0] ?? "Engineering"} role at ${p.startup.name}`,
    };
};

export const fillTemplate = (template: { subject: string; body: string }, p: FactPack) => {
    const values = slotValues(p);
    const fill = (text: string) =>
        text
            .replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => values[key] ?? "")
            .replace(/[ \t]+\n/g, "\n")
            .replace(/\n{3,}/g, "\n\n")
            .replace(/ {2,}/g, " ")
            .trim();
    return { subject: fill(template.subject).replace(/^—\s*|\s*—$/g, ""), body: fill(template.body) };
};

export const followUpText = (p: FactPack, originalSubject: string) => ({
    subject: originalSubject.toLowerCase().startsWith("re:") ? originalSubject : `Re: ${originalSubject}`,
    body: `Hi ${p.them.firstName},

Just bringing this back to the top of your inbox in case it got buried. I know things move fast at ${p.startup.name}, so even a two-line reply would mean a lot.

${signOff(p)}`,
});

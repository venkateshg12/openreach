import { displayName, urlsIn } from "./cv";
import { firstNameOf, type FactPack } from "./facts";

/*
  The email's shape is fixed in code, not left to the model: the model writes four paragraphs
  (intro → why this company → my project → one-question ask) and this file assembles them with the
  greeting and a sign-off carrying the sender's GitHub and LinkedIn from the CV. `checkQuality` then
  measures the result; any failure triggers one regeneration with these exact reasons.
 */

export interface DraftParts {
    subject: string;
    intro: string;
    why: string;
    project: string;
    ask: string;
}

export const WORDS_MIN = 90;
export const WORDS_MAX = 130;

// Case-insensitive. The user's list, plus the obvious variants of each phrase.
export const BANNED: { label: string; re: RegExp }[] = [
    { label: "aligns with", re: /\balign(s|ed|ing)? (with|perfectly)\b/i },
    // The same empty claim in other words.
    { label: "matches my …", re: /\bmatch(es|ed|ing)? (my|the) (\w+ )?(interests?|stack|skills?|experience|background|work)\b/i },
    { label: "passionate", re: /\bpassionate\b/i },
    { label: "I would love to", re: /\bi(?: would|'d|’d) love to\b/i },
    { label: "hope this email finds you well", re: /\bhope (this|my) (e-?mail|message|note) finds you\b/i },
    { label: "leverage", re: /\bleverag(e|es|ed|ing)\b/i },
    { label: "excited to", re: /\bexcited to\b/i },
    { label: "reach out", re: /\breach(es|ed|ing)? out\b/i },
];

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
// Models like non-breaking hyphens and spaces; some mail clients render them badly.
const oneLine = (s: string) => s.replace(/\u2011/g, "-").replace(/\s+/g, " ").trim();

export const signOff = (p: FactPack) => {
    const lines = ["Thanks,", firstNameOf(displayName(p.me.name))];
    if (p.me.links?.github) lines.push(`GitHub: ${p.me.links.github}`);
    if (p.me.links?.linkedin) lines.push(`LinkedIn: ${p.me.links.linkedin}`);
    return lines.join("\n");
};

/** Greeting + the four paragraphs + sign-off. */
export const assemble = (parts: DraftParts, p: FactPack) => ({
    subject: oneLine(parts.subject).replace(/^subject:\s*/i, ""),
    body: [`Hi ${p.them.firstName || firstNameOf(p.them.name)},`, oneLine(parts.intro), oneLine(parts.why), oneLine(parts.project), oneLine(parts.ask), signOff(p)].join("\n\n"),
});

export interface QualityReport {
    ok: boolean;
    words: number;
    problems: string[];
}

export const checkQuality = (parts: DraftParts, p: FactPack): QualityReport => {
    const problems: string[] = [];
    const paragraphs = [parts.intro, parts.why, parts.project, parts.ask];
    const words = paragraphs.reduce((n, s) => n + wordCount(s), 0);

    if (paragraphs.some((s) => !s.trim())) problems.push("one of the four paragraphs (intro, why, project, ask) is empty");
    if (words < WORDS_MIN || words > WORDS_MAX) problems.push(`the four paragraphs total ${words} words; they must total ${WORDS_MIN}–${WORDS_MAX}`);

    const subjectWords = wordCount(parts.subject);
    if (subjectWords < 3 || subjectWords > 7) problems.push(`the subject has ${subjectWords} words; it must have 3–7`);
    if (/\b(i|me|my|i'm|i’m)\b/i.test(parts.subject)) problems.push("the subject is about me; make it about them (no I/me/my)");
    if (!parts.subject.toLowerCase().includes(p.startup.name.toLowerCase())) problems.push(`the subject must name ${p.startup.name}`);

    const text = [parts.subject, ...paragraphs].join("\n");
    for (const b of BANNED) if (b.re.test(text)) problems.push(`it uses the banned phrase "${b.label}"`);

    const questions = (text.match(/\?/g) ?? []).length;
    if (questions !== 1) problems.push(`it has ${questions} question marks; it must have exactly one, at the end of the ask`);
    else if (!parts.ask.includes("?")) problems.push("the one question mark must be in the ask");

    const myFirst = firstNameOf(displayName(p.me.name)).toLowerCase();
    if (!/^\s*(i['’]m|i am)\b/i.test(parts.intro)) problems.push(`the intro must be a full sentence starting "I'm"`);
    if (!parts.intro.toLowerCase().includes(myFirst)) problems.push(`the intro must start with my name (${firstNameOf(displayName(p.me.name))}) and what I do now`);
    if (!parts.why.toLowerCase().includes(p.startup.name.toLowerCase())) problems.push(`the why paragraph must name ${p.startup.name} and one specific fact about it`);
    const projects = p.me.projects ?? [];
    if (projects.length > 0) {
        const named = projects.filter((x) => parts.project.toLowerCase().includes(x.name.toLowerCase()));
        if (named.length !== 1) problems.push(`the project paragraph must be about exactly one project from MY PROJECTS (${projects.map((x) => x.name).join(", ")}), named as written`);
        else if (named[0]!.link && !parts.project.includes(named[0]!.link)) problems.push(`the project paragraph must include ${named[0]!.name}'s link exactly: ${named[0]!.link}`);
    }
    // Any link written must be one from the CV.
    const known = new Set([...projects.map((x) => x.link), p.me.links?.github, p.me.links?.linkedin].filter(Boolean) as string[]);
    for (const u of urlsIn(parts.project)) if (!known.has(u)) problems.push(`the link ${u} is not in the CV; remove it`);

    return { ok: problems.length === 0, words, problems };
};

/*
  Facts read straight from the saved CV text, in code (no model): projects, profile links, and the
  sender's current status. Everything returned here is a substring of the CV, so a draft that uses it
  can't claim a project or a link the user doesn't have.
 */

export interface CvProject {
    name: string;
    tagline: string;
    tech: string[];
    points: string[]; // the first bullets, verbatim (joined across wrapped lines)
    link: string | null; // a URL from the CV that names this project (repo or live site)
}

export interface CvLinks {
    github: string | null; // the profile, e.g. github.com/user (not a repo)
    linkedin: string | null;
    all: string[];
}

// Headings that end the Projects section.
const SECTION = /^(projects?|personal projects|technical skills|skills|education|experience|work experience|achievements|certifications?|publications|awards|leadership|activities|interests|links|languages)\b[:\s]*$/i;
const BULLET = /^[•\-–*▪●◦]\s*/;
// A whole project on one line, with no bullets: "tinyRAG — retrieval-augmented QA over course notes."
const ONE_LINER = /^([A-Za-z0-9][\w.+'&]*(?: [\w.+'&]+){0,3})\s+[—–]\s+(\S.*)$/;

const cleanUrl = (u: string) => u.replace(/^(https?:\/\/)?(www\.)?/i, "").replace(/[)\].,;|]+$/, "").replace(/\/$/, "");

/** Every URL-looking string in the text, normalised to "host/path" with no scheme. */
export const urlsIn = (text: string): string[] => {
    const found = text.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9.-]*\.(?:com|io|dev|app|in|me|so|co|org|net|ai|xyz|tech|site|page)(?:\/[^\s)|,]*)?/gi) ?? [];
    // A bare "Socket.IO" or "Trigger.dev" is a technology, not a link: a URL needs a scheme, www or a path.
    return [...new Set(found.filter((u) => /^(https?:\/\/|www\.)/i.test(u) || u.includes("/")).map(cleanUrl))].filter((u) => !/@/.test(u));
};

export const cvLinks = (text: string): CvLinks => {
    const all = urlsIn(text);
    const github = all.find((u) => /^github\.com\/[^/]+$/i.test(u)) ?? null;
    const linkedin = all.find((u) => /^linkedin\.com\/in\/[^/]+$/i.test(u)) ?? null;
    return { github, linkedin, all };
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The Projects section, parsed into header line → tech line → bullets. */
export const cvProjects = (text: string): CvProject[] => {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const start = lines.findIndex((l) => /^(projects?|personal projects)\b[:\s]*$/i.test(l));
    if (start === -1) return [];
    const links = cvLinks(text).all;

    const projects: CvProject[] = [];
    let current: CvProject | null = null;
    let expectTech = false;
    for (const line of lines.slice(start + 1)) {
        if (SECTION.test(line)) break;
        const single = ONE_LINER.exec(line);
        if (single) {
            const [, name, what] = single;
            current = { name: name!, tagline: "", tech: [], points: [what![0]!.toUpperCase() + what!.slice(1)], link: null };
            const key = slug(current.name);
            current.link = key.length >= 3 ? links.find((u) => slug(u).includes(key)) ?? null : null;
            projects.push(current);
            expectTech = false;
        } else if (BULLET.test(line)) {
            if (current) current.points.push(line.replace(BULLET, ""));
            expectTech = false;
        } else if (current && current.points.length > 0 && !line.includes(" | ") && !/^[A-Z][\w.-]*\s*\|/.test(line)) {
            // a bullet wrapped onto the next line
            current.points[current.points.length - 1] += ` ${line}`;
        } else if (expectTech && current && line.includes(",")) {
            current.tech = line.split(",").map((t) => t.trim()).filter(Boolean);
            expectTech = false;
        } else {
            // A header: "Name | Tagline Live GitHub" or just "Name".
            const [name, ...rest] = line.split("|");
            // Only the trailing link labels ("Live GitHub") go; "Live" inside a title stays.
            const tagline = rest.join("|").replace(/(\s+(live|github|demo|code|link|website))+\s*$/i, "").replace(/\s+/g, " ").trim();
            current = { name: name!.trim(), tagline, tech: [], points: [], link: null };
            const key = slug(current.name);
            const matching = key.length >= 3 ? links.filter((u) => slug(u).includes(key)) : [];
            // The repo is the most checkable proof; fall back to a live site.
            current.link = matching.find((u) => /^github\.com\/[^/]+\/[^/]+/i.test(u)) ?? matching[0] ?? null;
            projects.push(current);
            expectTech = true;
        }
    }
    const kept = projects.filter((p) => p.name.length > 1 && p.points.length > 0).map((p) => ({ ...p, points: p.points.slice(0, 8) }));

    // A repo named differently from its project ("ShopyMart" → github.com/me/e-commerce-fullstack) can't be
    // matched by name. The PDF lists each project's links in order (live site, then repo), so when the
    // project links are exactly two per project, pair them by position.
    const profileLinks = (u: string) => /^github\.com\/[^/]+$/i.test(u) || /^linkedin\.com\//i.test(u) || /^leetcode\.com\//i.test(u);
    const tail = text.includes("Links in this PDF:") ? urlsIn(text.split("Links in this PDF:")[1]!) : [];
    const projectLinks = tail.filter((u) => !profileLinks(u));
    if (projectLinks.length === kept.length * 2) {
        kept.forEach((p, i) => {
            if (p.link) return;
            const pair = [projectLinks[i * 2]!, projectLinks[i * 2 + 1]!];
            p.link = pair.find((u) => /^github\.com\/[^/]+\/[^/]+/i.test(u)) ?? pair[0]!;
        });
    }
    return kept;
};

const words = (s: string) => new Set(s.toLowerCase().replace(/\.js\b/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 2));
const STOP = new Set(["and", "the", "for", "with", "that", "from", "into", "its", "their", "your", "you", "are", "was", "built", "build", "using"]);

/**
 * The GitHub and LinkedIn profiles a draft may link, in the same "host/path" form as cvLinks. A profile
 * saved with the links field uses exactly those; older profiles (null there) read them from the CV text.
 */
export const senderLinks = (saved: unknown, cvText: string): { github: string | null; linkedin: string | null } => {
    if (!Array.isArray(saved)) {
        const l = cvLinks(cvText);
        return { github: l.github, linkedin: l.linkedin };
    }
    const urls = (saved as { url?: string }[]).map((l) => cleanUrl(l.url ?? ""));
    return {
        github: urls.find((u) => /^github\.com\/[^/]+$/i.test(u)) ?? null,
        linkedin: urls.find((u) => /^linkedin\.com\/in\/[^/]+$/i.test(u)) ?? null,
    };
};

interface SavedProject { name: string; description?: string; tech?: string[]; link?: string }

/**
 * The projects a draft may mention. A profile saved with the projects field uses exactly those (the
 * user reviewed them, and an empty list means they removed them all). Older profiles have null there,
 * so their projects are still read from the CV text.
 */
export const profileProjects = (saved: unknown, cvText: string): CvProject[] => {
    if (!Array.isArray(saved)) return cvProjects(cvText);
    return (saved as SavedProject[]).map((p) => ({
        name: p.name,
        tagline: "",
        tech: p.tech ?? [],
        // The description is the user's own text, one point per line (older ones are a paragraph, split
        // into sentences), so the writer sees separate points.
        points: (p.description ?? "")
            .split((p.description ?? "").includes("\n") ? /\n+/ : /(?<=[.!?])\s+/)
            .map((x) => x.replace(/^[•\-*–·▪◦]\s*/, "").trim())
            .filter(Boolean)
            .slice(0, 4),
        link: p.link ? p.link.replace(/^https?:\/\//i, "").replace(/\/$/, "") : null,
    }));
};

/** Template fallback only: the project sharing the most words with the company. The model chooses for itself. */
export const mostRelevantProject = (projects: CvProject[], company: string): CvProject | null => {
    if (projects.length === 0) return null;
    const target = [...words(company)].filter((w) => !STOP.has(w));
    const score = (p: CvProject) => {
        const mine = words([p.name, p.tagline, p.tech.join(" "), p.points.join(" ")].join(" "));
        return target.filter((w) => mine.has(w)).length;
    };
    return [...projects].sort((a, b) => score(b) - score(a))[0]!;
};

/** "Bytesfer Solutions (OPC) Pvt. Ltd." → "Bytesfer Solutions": nobody writes the legal suffix in an email. */
export const shortCompany = (name: string) =>
    name.replace(/\s*(\((opc|p)\)\s*)?((pvt|private)\.?\s*)?(ltd|limited)\.?$|\s*\bllp\.?$|,?\s*\binc\.?$/i, "").trim() || name;

/** "VENKATESH GURUGUBELLI" → "Venkatesh Gurugubelli"; mixed-case names are left alone. */
export const displayName = (name: string) =>
    name === name.toUpperCase() ? name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : name;

interface StatusEdu { endYear?: number | null }
interface StatusJob { title?: string; endYear?: number | null }

/** intern / employed / student, from the parsed CV: a current role (no end year) wins over study. */
export const senderStatus = (education: StatusEdu[], experience: StatusJob[], year = new Date().getFullYear()): "intern" | "employed" | "student" | "unknown" => {
    const now = experience.find((x) => !x.endYear);
    if (now) return /\bintern(ship)?\b/i.test(now.title ?? "") ? "intern" : "employed";
    if (education.some((e) => (e.endYear ?? 0) >= year)) return "student";
    return "unknown";
};

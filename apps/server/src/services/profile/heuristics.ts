import { PROFILE_LIMITS, type ExtractedProfile } from "@repo/types";
import { cvProjects } from "../draft/cv";

/*
  The no-model fallback for CV extraction. Deliberately conservative: it only fills what it can
  recognise with confidence (known institution words, a skills vocabulary, year ranges), and the user
  fills the rest on the review screen. Wrong facts are worse than missing ones.
 */

const INSTITUTION_WORDS = /\b(university|institute|college|iit|iiit|nit|bits|school of|academy|vidyalaya|polytechnic)\b/i;
const DEGREE = /\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?e\.?|m\.?\s?e\.?|b\.?\s?sc|m\.?\s?sc|bca|mca|mba|b\.?\s?com|ph\.?\s?d|bachelor[^,\n]*|master[^,\n]*)\b/i;
const YEAR_RANGE = /((?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:19|20)\d{2}|present|current|now)/i;
const EMAIL_OR_URL = /@|https?:\/\/|www\./i;

export const SKILL_VOCABULARY = [
    "JavaScript", "TypeScript", "Python", "Java", "Go", "Golang", "Rust", "C++", "C#", "Kotlin", "Swift", "Ruby", "PHP", "SQL",
    "React", "Next.js", "Vue", "Angular", "Svelte", "Node.js", "Express", "NestJS", "Django", "Flask", "FastAPI", "Spring Boot",
    "PostgreSQL", "MySQL", "MongoDB", "Redis", "Kafka", "RabbitMQ", "Elasticsearch", "GraphQL", "REST", "gRPC",
    "AWS", "GCP", "Azure", "Docker", "Kubernetes", "Terraform", "Linux", "Git", "CI/CD",
    "TensorFlow", "PyTorch", "scikit-learn", "Pandas", "NumPy", "LLM", "LangChain", "RAG", "NLP", "Computer Vision",
    "Machine Learning", "Deep Learning", "Data Science", "Tailwind", "Figma", "Android", "iOS", "Flutter", "React Native",
    "Prisma", "BullMQ", "Zod", "Vite", "Supabase", "Firebase", "Solidity", "Blockchain",
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const findSkills = (text: string): string[] =>
    SKILL_VOCABULARY.filter((skill) => new RegExp(`(^|[^A-Za-z0-9])${escape(skill)}($|[^A-Za-z0-9])`, "i").test(text));

const SINGLE_YEAR = /\b((?:19|20)\d{2})\b/;
const CITIES = ["Bengaluru", "Bangalore", "Hyderabad", "Mumbai", "Delhi", "New Delhi", "Gurugram", "Gurgaon", "Noida", "Pune", "Chennai", "Kolkata", "Ahmedabad", "Jaipur", "Kochi", "Chandigarh", "Indore", "Coimbatore"];

const yearsOf = (line: string) => {
    const m = YEAR_RANGE.exec(line);
    if (m) return { startYear: Number(m[1]), endYear: /^\d+$/.test(m[2]!) ? Number(m[2]) : null };
    const y = SINGLE_YEAR.exec(line);
    return y ? { startYear: Number(y[1]), endYear: Number(y[1]) } : { startYear: null, endYear: null };
};

// CV section headings, matched on a whole line ("Work Experience", "SKILLS:", "Education & Training").
const SECTIONS: [key: string, re: RegExp][] = [
    ["education", /^(education|academics?|academic background|qualifications?)\b/i],
    ["experience", /^(work experience|professional experience|experience|employment|internships?|work history)\b/i],
    ["skills", /^(technical skills|skills|tech stack|technologies|tools)\b/i],
    ["interests", /^(interests|areas of interest|hobbies)\b/i],
    ["achievements", /^(achievements?|awards?|honou?rs|accomplishments)\b/i],
    ["certifications", /^(certifications?|certificates?|licen[cs]es (?:and|&) certifications)\b/i],
    ["other", /^(projects?|publications?|positions? of responsibility|extra-?curricular|volunteering|summary|about|profile|objective|languages)\b/i],
];
const headingOf = (line: string) =>
    line.length <= 40 && !/[.,]$/.test(line) ? SECTIONS.find(([, re]) => re.test(line.replace(/[:\s]+$/, "")))?.[0] : undefined;

const splitSections = (lines: string[]) => {
    const out: Record<string, string[]> = { head: [] };
    let current = "head";
    for (const line of lines) {
        const h = headingOf(line);
        if (h) { current = h; out[h] ??= []; continue; }
        (out[current] ??= []).push(line);
    }
    return out;
};

const listItems = (lines: string[] = []) =>
    lines.join(", ").split(/[,;•|·]/).map((t) => t.replace(/^[-*\s]+/, "").trim()).filter((t) => t.length > 1 && t.length <= 60);

// "Company — Title, 2024", "Company | Title | 2023 – 2024", "Title at Company (2022–2023)"
const ENTRY_SEP = /\s+[—–-]\s+|\s*\|\s*/;
const parseExperience = (lines: string[] = []) => {
    const out: { company: string; title: string; location: string; startYear: number | null; endYear: number | null; description: string }[] = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const next = lines[i + 1] ?? "";
        const withYears = YEAR_RANGE.test(line) || SINGLE_YEAR.test(line) ? line : `${line} ${/^\(?((?:19|20)\d{2})/.test(next) ? next : ""}`;
        const hasYear = YEAR_RANGE.test(withYears) || SINGLE_YEAR.test(withYears);
        let company = "", title = "";
        // Drop the dates first, so the dash inside "2023 - 2024" isn't read as a separator.
        const bare = line.replace(/\(?\s*((?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:19|20)\d{2}|present|current|now)\s*\)?/gi, "").replace(/\(?\b(?:19|20)\d{2}\b\)?/g, "").replace(/[\s,|]+$/, "").trim();
        const at = /^(.{3,60}?)\s+at\s+(.{2,60}?)\s*$/i.exec(bare);
        if (at) {
            title = at[1]!.trim();
            company = at[2]!.trim();
        } else if (ENTRY_SEP.test(bare)) {
            const [a, b = ""] = bare.split(ENTRY_SEP);
            company = a!.trim();
            title = b.split(",")[0]!.trim();
        }
        // Description lines are sentences; entry lines are short and carry a year.
        if (!company || !hasYear || company.length > 60 || /[.]$/.test(company) || EMAIL_OR_URL.test(line)) {
            // Every point under a role, one per line (a wrapped bullet's second line joins the one before).
            if (out.length && line.length > 20) {
                const last = out[out.length - 1]!;
                const text = line.replace(/^[•\-*–·▪◦]\s*/, "");
                const wrapped = last.description && !/^[•\-*–·▪◦]/.test(line) && /^[a-z(]/.test(text);
                last.description = (last.description ? `${last.description}${wrapped ? " " : "\n"}${text}` : text).slice(0, PROFILE_LIMITS.description);
            }
            continue;
        }
        out.push({ company, title, location: "", ...yearsOf(withYears), description: "" });
    }
    return out.slice(0, 8);
};

const parseEducation = (lines: string[]) => {
    const out: { institution: string; degree: string; field: string; location: string; startYear: number | null; endYear: number | null }[] = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (!INSTITUTION_WORDS.test(line) || EMAIL_OR_URL.test(line) || line.length > 160) continue;
        // A wrapped line often carries the years on its own ("2022 – 2026").
        const next = lines[i + 1] ?? "";
        const joined = YEAR_RANGE.test(line) || !YEAR_RANGE.test(next) ? line : `${line} ${next}`;
        const parts = joined.split(/\s+[—–]\s+|\s+-\s+|[,|•·]/).map((p) => p.trim()).filter(Boolean);
        const institution = parts[0]!.replace(YEAR_RANGE, "").trim();
        const degree = DEGREE.exec(joined)?.[0]?.trim() ?? "";
        const field = parts.slice(1).find((p) => !DEGREE.test(p) && !YEAR_RANGE.test(p) && !SINGLE_YEAR.test(p) && /^[A-Za-z &]{3,60}$/.test(p)) ?? "";
        if (institution.length > 2) out.push({ institution, degree, field, location: "", ...yearsOf(joined) });
    }
    return out.slice(0, 4);
};

const BULLET = /^[•\-*–·▪◦]\s*/;
const achievementLines = (lines: string[] = [], max: number = PROFILE_LIMITS.achievements) => {
    const out: string[] = [];
    for (const line of lines) {
        const text = line.replace(BULLET, "").trim();
        if (!text) continue;
        if (out.length && !BULLET.test(line) && /^[a-z(]/.test(text)) out[out.length - 1] = `${out[out.length - 1]} ${text}`;
        else out.push(text);
    }
    return out.filter((t) => t.length >= 6).map((t) => t.slice(0, 200)).slice(0, max);
};

export const heuristicExtract = (text: string): ExtractedProfile => {
    // pdfToText appends the PDF's hyperlinks; they belong to no section (projects read them separately).
    const lines = text.split("Links in this PDF:")[0]!.split("\n").map((l) => l.trim()).filter(Boolean);
    const sections = splitSections(lines);
    const head = sections.head ?? [];
    const fullName = head.find((l) => /^[A-Za-z][A-Za-z .'-]{2,40}$/.test(l) && l.split(" ").length <= 4 && !INSTITUTION_WORDS.test(l)) ?? "";
    const email = /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(head.join(" "))?.[0]?.toLowerCase() ?? "";
    const contactLine = head.find((l) => EMAIL_OR_URL.test(l) || /\+?\d[\d\s-]{8,}/.test(l)) ?? "";
    const location = CITIES.find((c) => new RegExp(`\\b${c}\\b`, "i").test(contactLine)) ?? "";
    // The first sentence-like line under the name and contacts reads as a headline.
    const headline = head.find((l) => l !== fullName && l !== contactLine && !EMAIL_OR_URL.test(l) && l.length >= 15 && l.length <= 200) ?? "";

    const education = parseEducation(sections.education?.length ? sections.education : lines);
    const sectionSkills = listItems(sections.skills).filter((t) => t.split(" ").length <= 4);
    const vocabSkills = findSkills(text);
    const skills = [...vocabSkills, ...sectionSkills.filter((t) => !vocabSkills.some((v) => v.toLowerCase() === t.toLowerCase()))].slice(0, 40);

    return {
        fullName,
        email,
        headline,
        location,
        education,
        // Only entries that look like "Company — Title, year"; anything ambiguous is left for the user.
        experience: parseExperience(sections.experience),
        projects: cvProjects(text)
            .slice(0, PROFILE_LIMITS.projects)
            .map((p) => ({ name: p.name.slice(0, 80), description: [p.tagline, ...p.points].filter(Boolean).join("\n").slice(0, PROFILE_LIMITS.description), tech: p.tech.filter((t) => t.length <= 40).slice(0, 15), link: p.link ? (/^https?:\/\//i.test(p.link) ? p.link : `https://${p.link}`) : "" })),
        // One line per bullet; a wrapped bullet's second line is short and carries no bullet, so it joins the one before.
        achievements: achievementLines(sections.achievements),
        // Names only: a trailing " – Coursera, 2024" or " (2024)" is the issuer and date, not the name.
        certifications: achievementLines(sections.certifications, PROFILE_LIMITS.certifications).map((c) => c.replace(/\s+[–—|-]\s+.*$/, "").replace(/\s*\(\d{4}\)$/, "").trim()).filter(Boolean),
        skills,
        interests: listItems(sections.interests).filter((t) => t.split(" ").length <= 5 && !/[.!?]$/.test(t)).slice(0, 20),
        targetRoles: [],
        preferredSectors: [],
        preferredCities: [],
        stagePreference: "any",
        lookingFor: "",
    };
};

import { extractedProfileSchema, profileSchema, type ExtractedProfile, type ProfileInput } from "@repo/types";
import { extractLinks, getDocumentProxy } from "unpdf";
import { BAD_REQUEST, NOT_FOUND } from "../constants/http";
import { orm } from "../prisma/db";
import appAssert from "../utils/errors/appAssert";
import { AppError } from "../utils/errors/appError";
import { embed } from "./embedding.service";
import { extractJsonObject, generate } from "./llm/generate";
import { heuristicExtract } from "./profile/heuristics";

/*
  The user's background: CV → text → structured draft (LLM, or heuristics when no model answers) →
  the user reviews and edits → saved. Only the saved profile feeds matching and drafting.
 */

const MAX_CV_CHARS = 12_000;

// A CV is a page or two; reading more only lets a huge PDF tie up the event loop.
const MAX_CV_PAGES = 15;

export const pdfToText = async (buffer: Buffer): Promise<string> => {
    // The browser's mimetype is only a claim; the file must actually start like a PDF.
    appAssert(buffer.subarray(0, 5).toString("latin1") === "%PDF-", BAD_REQUEST, "That file isn't a readable PDF");
    let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
    try {
        pdf = await getDocumentProxy(new Uint8Array(buffer));
    } catch {
        throw new AppError(BAD_REQUEST, "That PDF couldn't be read. Try exporting it again, or paste the text instead");
    }
    try {
        const pages: string[] = [];
        for (let i = 1; i <= Math.min(pdf.numPages, MAX_CV_PAGES); i++) {
            const content = await (await pdf.getPage(i)).getTextContent();
            pages.push(content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""));
        }
        let text = pages.join("\n");
        // "Live" / "GitHub" next to a project are clickable hyperlinks: their URLs aren't in the text. Add them
        // (the PDF itself is never stored) so drafts can link the project. A failure here costs only the links.
        if (pdf.numPages <= MAX_CV_PAGES) {
            try {
                const urls = [...new Set((await extractLinks(pdf)).links.flat())].filter((u) => /^https?:\/\//i.test(u)).slice(0, 30);
                if (urls.length > 0) text += `\n\nLinks in this PDF:\n${urls.join("\n")}`;
            } catch {
                /* no links */
            }
        }
        return text;
    } catch {
        throw new AppError(BAD_REQUEST, "That PDF couldn't be read. Try exporting it again, or paste the text instead");
    } finally {
        await pdf.loadingTask.destroy();
    }
};

const EXTRACT_PROMPT = `You extract facts from a CV. Reply with ONE JSON object and nothing else, using exactly these keys:
{"fullName": string, "headline": string, "location": string,
 "education": [{"institution": string, "degree": string, "field": string, "location": string, "startYear": number|null, "endYear": number|null}],
 "experience": [{"company": string, "title": string, "location": string, "startYear": number|null, "endYear": number|null, "description": string}],
 "skills": string[], "interests": string[], "targetRoles": string[]}
Rules: copy names of institutions and companies exactly as written; never invent anything not in the CV; use null or [] when unknown; internships count as experience; "skills" are technologies and tools (max 25); "interests" are domains the person cares about (e.g. "developer tools", "fintech"); "targetRoles" are roles they seem to aim for (e.g. "Backend Engineer").`;

/**
 * The prompt asks for null when a value is unknown, but the schema's text fields only take strings
 * (an empty default). Treat null as "not given" everywhere, so one missing location doesn't throw
 * away an otherwise good extraction. Nulls inside lists are dropped for the same reason.
 */
export const dropNulls = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.filter((v) => v !== null).map(dropNulls);
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null).map(([k, v]) => [k, dropNulls(v)]));
    }
    return value;
};

export interface Extraction {
    profile: ExtractedProfile;
    method: "llm" | "heuristic";
    model: string | null;
    cvText: string;
}

export const extractProfileFromText = async (rawText: string): Promise<Extraction> => {
    const cvText = rawText.replace(/\u0000/g, "").trim().slice(0, MAX_CV_CHARS);
    appAssert(cvText.length >= 40, BAD_REQUEST, "Could not read text from this CV. Is it a scanned image? Try filling the form instead.");

    const generated = await generate({
        purpose: "cv_extract",
        promptId: "cv-extract",
        promptVersion: "v2",
        temperature: 0,
        // Reasoning models (gpt-oss, Nemotron) spend part of this on hidden thinking before the JSON;
        // 1500 cut real CVs off mid-object. A full profile is ~1,200 tokens of output on its own.
        maxTokens: 4000,
        messages: [
            { role: "system", content: EXTRACT_PROMPT },
            { role: "user", content: `CV:\n"""\n${cvText}\n"""` },
        ],
        accept: (text) => {
            const parsed = extractedProfileSchema.safeParse(dropNulls(extractJsonObject(text)));
            // An extraction with no education and no experience is a failed read, not an empty CV.
            if (!parsed.success) return null;
            const p = parsed.data;
            return (p.education?.length ?? 0) + (p.experience?.length ?? 0) > 0 ? p : null;
        },
    });

    if (generated) return { profile: keepOnlyGrounded(generated.value, cvText), method: "llm", model: generated.model, cvText };
    return { profile: heuristicExtract(cvText), method: "heuristic", model: null, cvText };
};

/**
 * Drops extracted institutions and companies that don't literally appear in the CV text: a small
 * model sometimes "normalises" a college into a more famous one, and that would become a false claim.
 */
export const keepOnlyGrounded = (profile: ExtractedProfile, cvText: string): ExtractedProfile => {
    const haystack = cvText.toLowerCase().replace(/\s+/g, " ");
    const appears = (name: string) => {
        const needle = name.toLowerCase().replace(/\s+/g, " ").trim();
        return needle.length > 1 && haystack.includes(needle);
    };
    return {
        ...profile,
        education: (profile.education ?? []).filter((e) => appears(e.institution)),
        experience: (profile.experience ?? []).filter((e) => appears(e.company)),
    };
};

export const extractProfileFromPdf = async (buffer: Buffer) => extractProfileFromText(await pdfToText(buffer));

export const getProfile = async (userId: string) => orm.Profile.where({ userId }).first();

/** The text the semantic matcher compares with each startup's description. */
export const profileEmbeddingText = (p: ProfileInput) =>
    [
        p.headline,
        `Interested in ${[...p.interests, ...p.preferredSectors].join(", ")}`,
        `Wants to work as ${p.targetRoles.join(", ")}`,
        `Skills: ${p.skills.slice(0, 15).join(", ")}`,
        p.lookingFor,
    ]
        .filter(Boolean)
        .join(". ");

export const saveProfile = async (userId: string, input: unknown, extra: { cvText?: string; source?: "cv" | "manual" } = {}) => {
    const data = profileSchema.parse(input);
    const vectors = await embed([profileEmbeddingText(data)]).catch(() => null);
    const row = {
        ...data,
        embedding: vectors?.[0] ?? null,
        updatedAt: new Date().toISOString(),
        ...(extra.cvText !== undefined ? { cvText: extra.cvText } : {}),
        ...(extra.source ? { source: extra.source } : {}),
    };
    const existing = await orm.Profile.where({ userId }).select("id").first();
    const saved = existing ? await orm.Profile.where({ userId }).update(row) : await orm.Profile.create({ userId, ...row });
    appAssert(saved, NOT_FOUND, "Profile not found");
    return saved;
};

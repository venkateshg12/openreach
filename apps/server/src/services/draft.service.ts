import { createDraftsSchema, templateSchema, updateDraftSchema, type MatchSignal } from "@repo/types";
import { appErrorCode } from "../constants/appErrorCode";
import { BAD_REQUEST, CONFLICT, NOT_FOUND } from "../constants/http";
import { OutreachProducer } from "../jobs/producers/outreach.producer";
import { orm } from "../prisma/db";
import appAssert from "../utils/errors/appAssert";
import { asJson } from "../utils/json";
import { displayName, profileProjects, senderLinks, senderStatus, shortCompany } from "./draft/cv";
import { allowedCorpus, firstNameOf, type FactPack } from "./draft/facts";
import { checkGrounding, type GroundingReport } from "./draft/grounding";
import { quoteUntrusted } from "./llm/untrusted";
import { DRAFT_PROMPT_VERSION, draftMessages } from "./draft/prompt";
import { assemble, checkQuality, type DraftParts, type QualityReport } from "./draft/quality";
import { DEFAULT_TEMPLATE, fillTemplate, followUpText } from "./draft/template";
import { extractJsonObject, generate } from "./llm/generate";
import { listAttachments } from "./attachment.service";

const arr = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

// ---------------------------------------------------------------- template

export const getTemplate = async (userId: string) => {
    const row = await orm.Template.where({ userId }).first();
    return row ? { subject: row.subject, body: row.body, isDefault: false } : { ...DEFAULT_TEMPLATE, isDefault: true };
};

export const saveTemplate = async (userId: string, input: unknown) => {
    const data = templateSchema.parse(input);
    const row = { ...data, updatedAt: new Date().toISOString() };
    await orm.Template.upsert({ create: { userId, ...row }, update: row, conflictOn: { userId } });
    return { ...data, isDefault: false };
};

// ---------------------------------------------------------------- facts

export const buildFactPack = async (userId: string, founderId: string): Promise<FactPack> => {
    // Independent reads run together: the database is a network round trip away.
    const [profile, founder, match] = await Promise.all([
        orm.Profile.where({ userId }).first(),
        orm.Founder.where({ id: founderId }).include("startup").first(),
        orm.Match.where({ userId, founderId }).first(),
    ]);
    appAssert(profile, BAD_REQUEST, "Add your background first", appErrorCode.ProfileRequired);
    appAssert(founder, NOT_FOUND, "Person not found");
    const shared = arr<MatchSignal>(match?.signals).filter((s) => s.type !== "semantic" && s.type !== "hiring" && s.type !== "stage_fit" && s.type !== "role_fit");
    const s = founder.startup;
    // Projects come from the saved profile (or, for older profiles, the CV text) and links from the CV
    // text, so a draft can only mention ones the user has.
    const cvText = profile.cvText ?? "";
    const links = senderLinks(profile.links, cvText);
    const education = arr<{ endYear?: number | null }>(profile.education);
    const experience = arr<{ title?: string; endYear?: number | null }>(profile.experience);
    return {
        me: {
            name: displayName(profile.fullName),
            headline: profile.headline ?? "",
            location: profile.location ?? "",
            education: arr(profile.education),
            experience: arr<{ company: string }>(profile.experience).map((x) => ({ ...x, company: shortCompany(x.company) })),
            skills: arr(profile.skills),
            targetRoles: arr(profile.targetRoles),
            lookingFor: profile.lookingFor ?? "",
            status: senderStatus(education, experience),
            projects: profileProjects(profile.projects, cvText).slice(0, 4),
            links: { github: links.github, linkedin: links.linkedin },
        },
        them: { firstName: firstNameOf(founder.name), name: founder.name, role: founder.role, education: arr(founder.education), experience: arr(founder.experience), bio: founder.bio ?? "" },
        startup: {
            name: s.name,
            description: s.description,
            sector: s.sector,
            city: s.city,
            stage: s.stage,
            tags: arr(s.tags),
            techTags: arr(s.techTags),
            hiring: s.hiring,
            careersUrl: s.careersUrl ?? "",
            fundingNote: s.fundingNote ?? "",
        },
        shared,
    };
};

/** The founder's best address, shown as "would go to". Never used as a real recipient in self_only. */
const intendedAddress = async (founderId: string) => {
    const emails = await orm.FounderEmail.where({ founderId }).all();
    const order = ["public", "valid", "catch_all", "unknown", "unchecked", "no_mx", "invalid"];
    return [...emails].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.confidence - a.confidence)[0]?.address ?? null;
};

// ---------------------------------------------------------------- creating

const OPEN_STATUSES = ["generating", "draft", "scheduled", "sending"];

/** Queues drafts for explicit people, or for the next `top` ranked people with no draft or card yet. */
export const createDrafts = async (userId: string, input: unknown) => {
    const body = createDraftsSchema.parse(input);
    const profile = await orm.Profile.where({ userId }).select("id").first();
    appAssert(profile, BAD_REQUEST, "Add your background first", appErrorCode.ProfileRequired);

    const existing = await orm.Draft.where({ userId }).select("founderId", "status", "kind").all();
    const busy = new Set(existing.filter((d) => d.kind === "initial" && (OPEN_STATUSES.includes(d.status) || d.status === "sent")).map((d) => d.founderId));
    const cards = new Set((await orm.PipelineCard.where({ userId }).select("founderId").all()).map((c) => c.founderId));

    let founderIds: string[];
    if (body.founderIds?.length) {
        founderIds = [...new Set(body.founderIds)].filter((id) => !busy.has(id));
    } else {
        const ranked = await orm.Match.where({ userId }).select("founderId").orderBy((m) => m.rank.asc()).all();
        founderIds = ranked.map((m) => m.founderId).filter((id) => !busy.has(id) && !cards.has(id)).slice(0, body.top);
    }

    // All drafts are prepared at once (each is a few round trips to the database), then written by
    // the background worker. Before, ten drafts took ten times as long before the button responded.
    const created = await Promise.all(
        founderIds.map(async (founderId) => {
            const [pack, intendedTo] = await Promise.all([buildFactPack(userId, founderId), intendedAddress(founderId)]);
            const draft = await orm.Draft.create({
                userId,
                founderId,
                kind: "initial",
                status: "generating",
                groundingFacts: asJson(pack),
                checkReport: asJson({ sampleIdx: 0 }),
                intendedTo,
            });
            await OutreachProducer.draft({ draftId: draft.id, sampleIdx: 0 });
            return draft.id;
        }),
    );
    return { created: created.length, skipped: (body.founderIds?.length ?? body.top ?? 0) - created.length, draftIds: created };
};

export const createFollowUp = async (userId: string, founderId: string) => {
    const lastSent = await orm.Draft.where({ userId, founderId, status: "sent" }).orderBy((d) => d.sentAt.desc()).first();
    appAssert(lastSent, BAD_REQUEST, "There is no sent email to follow up on");
    const open = await orm.Draft.where({ userId, founderId, kind: "follow_up" }).where((d) => d.status.in(OPEN_STATUSES)).first();
    appAssert(!open, CONFLICT, "A follow-up draft already exists");
    const pack = await buildFactPack(userId, founderId);
    const { subject, body } = followUpText(pack, lastSent.subject);
    return orm.Draft.create({
        userId,
        founderId,
        kind: "follow_up",
        status: "draft",
        subject,
        body,
        groundingFacts: asJson(pack),
        checkReport: asJson({ sampleIdx: 0, ...checkGrounding(body, allowedCorpus(pack)), method: "template" }),
        modelUsed: "template",
        intendedTo: lastSent.intendedTo,
    });
};

// ---------------------------------------------------------------- generating (worker)

export interface DraftResult {
    subject: string;
    body: string;
    model: string;
    report: GroundingReport & { quality?: QualityReport };
    attempts: number;
}

/** The model's four paragraphs, or null when the JSON is missing a part. */
const acceptDraft = (text: string): DraftParts | null => {
    const o = extractJsonObject(text) as Record<string, unknown> | null;
    if (!o) return null;
    const parts = ["subject", "intro", "why", "project", "ask"].map((k) => o[k]);
    if (!parts.every((v) => typeof v === "string")) return null;
    const [subject, intro, why, project, ask] = parts as string[];
    return { subject: subject!.trim(), intro: intro!.trim(), why: why!.trim(), project: project!.trim(), ask: ask!.trim() };
};

/**
 * Model → quality check + grounding check → ONE regeneration that lists every problem → template.
 * Always returns a usable draft. `template` is only used for the fallback.
 */
export const writeDraft = async (pack: FactPack, template: { subject: string; body: string }, sampleIdx: number, gen = generate): Promise<DraftResult> => {
    const allowed = allowedCorpus(pack, `${template.subject}\n${template.body}`);
    let fixes: string[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
        const result = await gen({
            purpose: "draft_email",
            promptId: "draft-email",
            promptVersion: DRAFT_PROMPT_VERSION,
            temperature: 0.6,
            // The email is ~130 words, but reasoning models think first; 900 ran out before the JSON.
            maxTokens: 2500,
            sampleIdx: sampleIdx * 2 + attempt,
            messages: draftMessages(pack, fixes),
            accept: acceptDraft,
        });
        if (!result) break; // no model answered: straight to the template
        const quality = checkQuality(result.value, pack);
        const { subject, body } = assemble(result.value, pack);
        const grounding = checkGrounding(`${subject}\n${body}`, allowed);
        if (quality.ok && grounding.ok) return { subject, body, model: result.model, report: { ...grounding, quality }, attempts: attempt + 1 };
        // The model's own words go back into the prompt, so each is a short, cleaned quote, never an instruction.
        fixes = [...quality.problems, ...grounding.unsupported.map((u) => `${quoteUntrusted(u)} is not in the facts; remove it`), ...grounding.fabricatedHistory.map((h) => `${quoteUntrusted(h)} implies a past conversation that never happened; remove it`)];
    }
    const filled = fillTemplate(template, pack);
    return { ...filled, model: "template", report: checkGrounding(`${filled.subject}\n${filled.body}`, allowed), attempts: 0 };
};

export const processDraft = async (draftId: string, sampleIdx: number) => {
    const draft = await orm.Draft.where({ id: draftId }).first();
    if (!draft || draft.status !== "generating") return; // deleted or edited meanwhile
    const pack = draft.groundingFacts as unknown as FactPack;
    const template = await getTemplate(draft.userId);
    const result = await writeDraft(pack, template, sampleIdx);
    await orm.Draft.where({ id: draftId, status: "generating" }).update({
        subject: result.subject,
        body: result.body,
        modelUsed: result.model,
        status: "draft",
        checkReport: asJson({ sampleIdx, attempts: result.attempts, ...result.report, method: result.model === "template" ? "template" : "llm" }),
        updatedAt: new Date().toISOString(),
    });
};

export const markDraftFailed = async (draftId: string, error: string) => {
    await orm.Draft.where({ id: draftId, status: "generating" }).update({ status: "failed", error: error.slice(0, 500), updatedAt: new Date().toISOString() });
};

// ---------------------------------------------------------------- reading and editing

const draftView = (d: {
    id: string; founderId: string; kind: string; status: string; subject: string; body: string; checkReport: unknown; modelUsed: string;
    intendedTo: string | null; sentTo: string | null; scheduledAt: string | null; sentAt: string | null; error: string | null; createdAt: string; updatedAt: string;
}) => ({
    id: d.id, founderId: d.founderId, kind: d.kind, status: d.status, subject: d.subject, body: d.body, checkReport: d.checkReport, modelUsed: d.modelUsed,
    intendedTo: d.intendedTo, sentTo: d.sentTo, scheduledAt: d.scheduledAt, sentAt: d.sentAt, error: d.error, createdAt: d.createdAt, updatedAt: d.updatedAt,
});

export const listDrafts = async (userId: string, box: "drafts" | "outbox") => {
    const statuses = box === "drafts" ? ["generating", "draft", "failed"] : ["scheduled", "sending", "sent"];
    const rows = await orm.Draft.where({ userId })
        .where((d) => d.status.in(statuses))
        .include("founder", (f) => f.select("id", "name", "role").include("startup", (s) => s.select("id", "name")))
        .include("attachments", (a) => a.select("id"))
        .orderBy((d) => d.updatedAt.desc())
        .all();
    return rows.map((d) => ({
        ...draftView(d),
        attachmentCount: d.attachments?.length ?? 0,
        person: d.founder ? { name: d.founder.name, role: d.founder.role, startup: d.founder.startup?.name ?? "" } : null,
    }));
};

export const getDraft = async (userId: string, draftId: string) => {
    const [d, attachments] = await Promise.all([
        orm.Draft.where({ id: draftId, userId })
            .include("founder", (f) => f.select("id", "name", "role").include("startup", (s) => s.select("id", "name")))
            .first(),
        listAttachments(draftId),
    ]);
    appAssert(d, NOT_FOUND, "Draft not found");
    const person = d.founder ? { name: d.founder.name, role: d.founder.role, startup: d.founder.startup?.name ?? "" } : null;
    // How sure we are of the founder's address: live sends use it to decide whether to ask the user to confirm.
    const email = d.intendedTo ? await orm.FounderEmail.where({ founderId: d.founderId, address: d.intendedTo }).select("status").first() : null;
    return { ...draftView(d), intendedStatus: email?.status ?? null, person, attachments };
};

export const updateDraft = async (userId: string, draftId: string, input: unknown) => {
    const data = updateDraftSchema.parse(input);
    const d = await orm.Draft.where({ id: draftId, userId }).first();
    appAssert(d, NOT_FOUND, "Draft not found");
    appAssert(d.status === "draft" || d.status === "failed" || d.status === "scheduled", CONFLICT, `A ${d.status} draft can't be edited`);
    const pack = d.groundingFacts as unknown as FactPack;
    const template = await getTemplate(userId);
    // The user may write anything; the check only warns, so they see which claims aren't backed.
    const report = checkGrounding(`${data.subject}\n${data.body}`, allowedCorpus(pack, `${template.subject}\n${template.body}`));
    const prev = (d.checkReport ?? {}) as Record<string, unknown>;
    // Conditional on the status we read: if a send claimed it meanwhile, this edit must not undo that.
    const updated = await orm.Draft.where({ id: draftId, status: d.status }).update({
        ...data,
        status: d.status === "failed" ? "draft" : d.status,
        checkReport: asJson({ ...prev, ...report, editedByUser: true }),
        updatedAt: new Date().toISOString(),
    });
    appAssert(updated, CONFLICT, "This email changed while you were editing; reload it");
    return draftView(updated);
};

export const regenerateDraft = async (userId: string, draftId: string) => {
    const d = await orm.Draft.where({ id: draftId, userId }).first();
    appAssert(d, NOT_FOUND, "Draft not found");
    appAssert(d.kind === "initial" && (d.status === "draft" || d.status === "failed"), CONFLICT, "Only an unsent first email can be regenerated");
    const sampleIdx = Number((d.checkReport as { sampleIdx?: number } | null)?.sampleIdx ?? 0) + 1;
    // Fresh facts, in case the profile or the ranking changed since.
    const pack = await buildFactPack(userId, d.founderId);
    const claimed = await orm.Draft.where({ id: draftId, status: d.status }).update({ status: "generating", error: null, groundingFacts: asJson(pack), checkReport: asJson({ sampleIdx }), intendedTo: await intendedAddress(d.founderId), updatedAt: new Date().toISOString() });
    appAssert(claimed, CONFLICT, "This email changed meanwhile; reload it");
    await OutreachProducer.draft({ draftId, sampleIdx });
    return { id: draftId, status: "generating" };
};

export const deleteDraft = async (userId: string, draftId: string) => {
    const d = await orm.Draft.where({ id: draftId, userId }).first();
    appAssert(d, NOT_FOUND, "Draft not found");
    appAssert(d.status !== "sent" && d.status !== "sending", CONFLICT, "A sent email can't be deleted");
    const deleted = await orm.Draft.where({ id: draftId, status: d.status }).delete();
    appAssert(deleted, CONFLICT, "This email changed meanwhile; reload it");
};

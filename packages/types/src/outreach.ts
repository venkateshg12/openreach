import { z } from "zod";

/* People, drafts, sending and the pipeline. */

export const SIGNAL_TYPES = [
    "same_institution",
    "same_employer",
    "same_city",
    "sector_interest",
    "skill_overlap",
    "role_fit",
    "stage_fit",
    "hiring",
    "semantic",
] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

export interface MatchSignal {
    type: SignalType;
    // short label shown in the Connection column, e.g. "IIT Madras"
    label: string;
    weight: number;
    // the user's fact and the founder's/startup's fact this signal rests on
    evidence: { user: string; person: string };
}

export const peopleQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    q: z.string().trim().max(100).optional(),
    sector: z.string().trim().max(60).optional(),
    stage: z.string().trim().max(30).optional(),
    city: z.string().trim().max(60).optional(),
    role: z.string().trim().max(30).optional(),
    connection: z.enum(SIGNAL_TYPES).optional(),
});
export type PeopleQuery = z.infer<typeof peopleQuerySchema>;

export const createDraftsSchema = z.object({
    // explicit founders, or the next `top` best-ranked people not contacted or drafted yet
    founderIds: z.array(z.string().uuid()).max(25).optional(),
    top: z.number().int().min(1).max(25).optional(),
}).refine((v) => (v.founderIds?.length ?? 0) > 0 || v.top, { message: "founderIds or top is required" });
export type CreateDraftsInput = z.infer<typeof createDraftsSchema>;

export const updateDraftSchema = z.object({
    subject: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(5000),
});
export type UpdateDraftInput = z.infer<typeof updateDraftSchema>;

export const sendDraftSchema = z.object({
    // ISO time in the future to schedule; absent sends now
    scheduledAt: z.string().datetime({ offset: true }).optional(),
    // Live mode: the unverified (catch-all or unknown) address the user confirmed they checked.
    confirmAddress: z.email().max(254).optional(),
});
export type SendDraftInput = z.infer<typeof sendDraftSchema>;

export const PIPELINE_STAGES = ["contacted", "replied", "meeting_set", "completed", "closed"] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const updatePipelineCardSchema = z.object({
    stage: z.enum(PIPELINE_STAGES).optional(),
    nextStep: z.string().trim().max(200).nullable().optional(),
    dueAt: z.string().datetime({ offset: true }).nullable().optional(),
    meetingAt: z.string().datetime({ offset: true }).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
});
export type UpdatePipelineCardInput = z.infer<typeof updatePipelineCardSchema>;

export const templateSchema = z.object({
    subject: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(3000),
});
export type TemplateInput = z.infer<typeof templateSchema>;

/** Slots a template may use. Each is filled only from saved, matched facts. */
export const TEMPLATE_SLOTS = [
    "firstName",
    "startup",
    "connection",
    "connectionShort",
    "myName",
    "myHeadline",
    "myBackground",
    "whyThem",
    "ask",
    "intro",
    "project",
    "signoff",
    "subjectLine",
] as const;

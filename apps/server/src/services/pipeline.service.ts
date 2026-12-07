import { updatePipelineCardSchema, type PipelineStage } from "@repo/types";
import { NOT_FOUND } from "../constants/http";
import { orm } from "../prisma/db";
import appAssert from "../utils/errors/appAssert";
import { asJson } from "../utils/json";

/*
  The outreach pipeline: one card per person contacted. Sending creates or refreshes it; the user
  moves it through replied → meeting set → completed (reply detection would need the restricted
  gmail.readonly scope, so stages are manual — see docs/METHODOLOGY.md).
 */

const FOLLOW_UP_AFTER_DAYS = 5;
const DAY_MS = 24 * 3600 * 1000;

interface HistoryEntry { at: string; stage: string; note: string }
const history = (value: unknown): HistoryEntry[] => (Array.isArray(value) ? (value as HistoryEntry[]) : []);

export const recordContact = async (userId: string, founderId: string, note: string, at: string) => {
    const card = await orm.PipelineCard.where({ userId, founderId }).first();
    const dueAt = new Date(new Date(at).getTime() + FOLLOW_UP_AFTER_DAYS * DAY_MS).toISOString();
    if (!card) {
        await orm.PipelineCard.create({
            userId, founderId, stage: "contacted", lastContactAt: at, nextStep: "Follow up if no reply", dueAt,
            history: asJson([{ at, stage: "contacted", note }]),
        });
        return;
    }
    await orm.PipelineCard.where({ id: card.id }).update({
        lastContactAt: at,
        ...(card.stage === "contacted" ? { nextStep: "Follow up if no reply", dueAt } : {}),
        history: asJson([...history(card.history), { at, stage: card.stage, note }]),
        updatedAt: at,
    });
};

const STAGE_NOTES: Record<PipelineStage, string> = {
    contacted: "Moved back to contacted",
    replied: "They replied",
    meeting_set: "Meeting set",
    completed: "Conversation done",
    closed: "Closed",
};

export const listCards = async (userId: string) => {
    const cards = await orm.PipelineCard.where({ userId })
        .include("founder", (f) => f.select("id", "name", "role").include("startup", (s) => s.select("id", "name")))
        .orderBy((c) => c.updatedAt.desc())
        .all();
    return cards.map((c) => ({
        id: c.id,
        founderId: c.founderId,
        stage: c.stage,
        nextStep: c.nextStep,
        dueAt: c.dueAt,
        meetingAt: c.meetingAt,
        notes: c.notes,
        lastContactAt: c.lastContactAt,
        history: history(c.history),
        updatedAt: c.updatedAt,
        person: c.founder ? { name: c.founder.name, role: c.founder.role, startup: c.founder.startup?.name ?? "" } : null,
    }));
};

export const updateCard = async (userId: string, cardId: string, input: unknown) => {
    const data = updatePipelineCardSchema.parse(input);
    const card = await orm.PipelineCard.where({ id: cardId, userId }).first();
    appAssert(card, NOT_FOUND, "Card not found");
    const now = new Date().toISOString();
    const stageChanged = data.stage && data.stage !== card.stage;
    const updated = await orm.PipelineCard.where({ id: cardId }).update({
        ...data,
        ...(stageChanged ? { history: asJson([...history(card.history), { at: now, stage: data.stage!, note: STAGE_NOTES[data.stage!] }]) } : {}),
        ...(stageChanged && data.stage === "meeting_set" && data.nextStep === undefined ? { nextStep: "Prepare for the call" } : {}),
        ...(stageChanged && (data.stage === "completed" || data.stage === "closed") && data.nextStep === undefined ? { nextStep: null, dueAt: null } : {}),
        updatedAt: now,
    });
    appAssert(updated, NOT_FOUND, "Card not found");
    return updated;
};

export const listMeetings = async (userId: string) => {
    const cards = await listCards(userId);
    return cards.filter((c) => c.meetingAt).map((c) => ({ id: c.id, founderId: c.founderId, meetingAt: c.meetingAt!, stage: c.stage, person: c.person, notes: c.notes }));
};

/** Contacted cards with no reply after FOLLOW_UP_AFTER_DAYS and no follow-up drafted yet. */
export const followUpsDue = async (userId: string) => {
    const cutoff = Date.now() - FOLLOW_UP_AFTER_DAYS * DAY_MS;
    const cards = (await listCards(userId)).filter((c) => c.stage === "contacted" && c.lastContactAt && new Date(c.lastContactAt).getTime() < cutoff);
    const followUps = await orm.Draft.where({ userId, kind: "follow_up" }).select("founderId", "status", "createdAt").all();
    return cards.filter((c) => !followUps.some((d) => d.founderId === c.founderId && new Date(d.createdAt).getTime() > new Date(c.lastContactAt!).getTime()));
};

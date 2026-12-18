import type { Job } from "bullmq";
import { orm } from "../../prisma/db";
import { markDraftFailed, processDraft } from "../../services/draft.service";
import { DAILY_SEND_CAP } from "../../constants/env";
import { claimSendSlot, isLive, liveGapMs, performSend, scheduleSend } from "../../services/send.service";
import type { DraftPayload, SendPayload } from "../interfaces/jobPayload";

export const processDraftJob = async (job: Job<DraftPayload>) => {
    try {
        await processDraft(job.data.draftId, job.data.sampleIdx);
    } catch (error) {
        // Out of retries: show it as failed so the user can regenerate.
        if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) await markDraftFailed(job.data.draftId, (error as Error).message);
        throw error;
    }
};

export const processSendJob = async (job: Job<SendPayload>) => {
    const draft = await orm.Draft.where({ id: job.data.draftId }).select("id", "userId", "status", "scheduledAt").first();
    // Cancelled, edited back to draft, or rescheduled (a newer job owns it): nothing to do.
    if (!draft || draft.status !== "scheduled" || !draft.scheduledAt || Date.parse(draft.scheduledAt) !== Number(String(job.id).split(":")[2])) return;
    const claim = await claimSendSlot(draft.userId, draft.id, "scheduled", isLive() ? liveGapMs() : 0);
    if (typeof claim === "object") {
        // Too soon after the last real send: move it to just after the gap. Nothing is dropped.
        const when = new Date(Date.now() + claim.paceMs + 1000).toISOString();
        await scheduleSend(draft.userId, draft.id, "scheduled", when, job.data.confirmAddress);
        return;
    }
    if (claim === "cap") {
        // Over today's cap when it came due: hand it back to the user instead of sending past the limit.
        await orm.Draft.where({ id: draft.id, status: "scheduled" }).update({
            status: "draft",
            scheduledAt: null,
            error: `Not sent: the daily limit of ${DAILY_SEND_CAP} emails was reached. Send or reschedule it.`,
            updatedAt: new Date().toISOString(),
        });
        return;
    }
    if (claim !== "claimed") return;
    // A live send the rules now refuse goes back to drafts with the reason (performSend does that).
    await performSend(draft.id, { confirmAddress: job.data.confirmAddress });
};

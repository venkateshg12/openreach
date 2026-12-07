import { JOB_NAMES } from "../../constants/queue";
import type { DraftPayload, SendPayload } from "../interfaces/jobPayload";
import { outreachQueue } from "../queues/outreach.queue";

export class OutreachProducer {
    static async draft(payload: DraftPayload) {
        // One job per draft and sample: a double click doesn't queue two generations.
        return outreachQueue.add(JOB_NAMES.OUTREACH.DRAFT, payload, { jobId: `draft:${payload.draftId}:${payload.sampleIdx}` });
    }

    /** A scheduled send, delayed until its time. The id includes the time, so a reschedule is a new job. */
    static async send(payload: SendPayload, delayMs: number, scheduledAt: string) {
        return outreachQueue.add(JOB_NAMES.OUTREACH.SEND, payload, {
            delay: Math.max(0, delayMs),
            jobId: `send:${payload.draftId}:${Date.parse(scheduledAt)}`,
            attempts: 1, // never resend automatically: a failed send goes back to drafts for the user
        });
    }
}

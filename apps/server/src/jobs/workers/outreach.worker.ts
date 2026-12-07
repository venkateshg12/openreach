import { Job, Worker } from "bullmq";
import { JOB_NAMES, QUEUE_NAMES } from "../../constants/queue";
import type { DraftPayload, SendPayload } from "../interfaces/jobPayload";
import { processDraftJob, processSendJob } from "../processors/outreach.processor";
import { redisConnection } from "../redis/connection";

export const outreachWorker = new Worker(
    QUEUE_NAMES.OUTREACH,
    async (job: Job) => {
        switch (job.name) {
            case JOB_NAMES.OUTREACH.DRAFT:
                return processDraftJob(job as Job<DraftPayload>);
            case JOB_NAMES.OUTREACH.SEND:
                return processSendJob(job as Job<SendPayload>);
            default:
                throw new Error(`Unknown job name: ${job.name}`);
        }
    },
    {
        connection: redisConnection,
        // Four drafts at a time. The models are hosted (the local one is off), so a draft mostly waits on
        // the network; four stays well inside the free tiers' per-minute limits, and 429s back off anyway.
        concurrency: 4,
        // A local 3B model can take over a minute; the lock must outlast one generation.
        lockDuration: 300_000,
    },
);

outreachWorker.on("failed", (job, err) => console.error(`[outreach] job ${job?.id} (${job?.name}) failed: ${err.message}`));
outreachWorker.on("error", (err) => console.error(`[outreach] worker connection error: ${err.message}`));

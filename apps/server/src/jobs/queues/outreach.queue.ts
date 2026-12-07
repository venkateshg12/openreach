import { Queue } from "bullmq";
import { QUEUE_NAMES } from "../../constants/queue";
import { redisConnection } from "../redis/connection";

/*
  Drafting (model calls, seconds to a minute on a local CPU model) and scheduled sends. Draft jobs
  retry with backoff; the writer itself already falls back to the template, so a retry only covers
  infrastructure failures (database, Redis).
 */
export const outreachQueue = new Queue(QUEUE_NAMES.OUTREACH, {
    connection: redisConnection,
    defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: { age: 24 * 3600, count: 2000 },
        removeOnFail: { age: 7 * 24 * 3600, count: 5000 },
    },
});

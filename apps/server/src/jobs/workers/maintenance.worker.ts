import { Job, Worker } from "bullmq";
import { JOB_NAMES, QUEUE_NAMES } from "../../constants/queue";
import {
    processDeleteExpiredAuth,
} from "../processors/maintenance.processor";
import { redisConnection } from "../redis/connection";

export const maintenanceWorker = new Worker(
    QUEUE_NAMES.MAINTENANCE,
    async (job: Job) => {
        switch (job.name) {
            case JOB_NAMES.MAINTENANCE.DELETE_EXPIRED_AUTH:
                return processDeleteExpiredAuth();
            default:
                throw new Error(`Unknown job name: ${job.name}`);
        }
    },
    { connection: redisConnection, concurrency: 1 }
);

maintenanceWorker.on("completed", (job, result) => {
    console.log(`[Worker] Job ${job.id} (${job.name}) completed: ${JSON.stringify(result)}`);
});
maintenanceWorker.on("failed", (job, err) => {
    console.error(`[Worker] Job ${job?.id} (${job?.name}) failed: ${err.message}`);
});
maintenanceWorker.on("error", (err) => {
    console.error(`[Worker Connection Error] ${err.message}`);
});

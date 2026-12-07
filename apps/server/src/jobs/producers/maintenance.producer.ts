import { JOB_NAMES } from "../../constants/queue";
import { maintenanceQueue } from "../queues/maintenance.queue";

const ONE_HOUR_MS = 60 * 60 * 1000;

// Fixed scheduler ids, so restarts and multiple workers update one schedule instead of adding more.
const SCHEDULES = [
    { id: "delete-expired-auth", every: ONE_HOUR_MS, name: JOB_NAMES.MAINTENANCE.DELETE_EXPIRED_AUTH },
];

export const scheduleMaintenanceJobs = async () => {
    for (const { id, every, name } of SCHEDULES) {
        await maintenanceQueue.upsertJobScheduler(id, { every }, { name });
    }
};

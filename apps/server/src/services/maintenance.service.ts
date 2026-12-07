import { pool } from "../prisma/db";

const BATCH_SIZE = 1000;

// A single statement can't be told to stop early, so the rows are removed a batch at a time. That
// keeps each transaction short and the table available while a large backlog is cleared.
const deleteInBatches = async (table: string, condition: string): Promise<number> => {
    let total = 0;

    while (true) {
        const { rowCount } = await pool.query(
            `DELETE FROM "${table}"
             WHERE id IN (SELECT id FROM "${table}" WHERE ${condition} LIMIT $1)`,
            [BATCH_SIZE]
        );
        total += rowCount ?? 0;
        if ((rowCount ?? 0) < BATCH_SIZE) return total;
    }
};

// Postgres has no TTL index, so expired auth rows have to be removed by a job.
export const deleteExpiredAuthRows = async () => ({
    sessions: await deleteInBatches("Session", `"expiresAt" < now()`),
    verificationLinks: await deleteInBatches("VerificationLink", `"expiresAt" < now()`),
});

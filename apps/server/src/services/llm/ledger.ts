import { orm } from "../../prisma/db";

/*
  The call ledger (C1): one row per request sent to a provider, whatever the outcome, even at $0.
  Daily quota checks count today's rows (UTC). Network errors never reached the provider, so they
  don't count against its quota.
 */

export type CallOutcome = "ok" | "unparseable" | "rate_limited" | "server_error" | "client_error" | "network_error";

export interface LedgerRow {
    provider: string;
    modelId: string;
    purpose: string;
    outcome: CallOutcome;
    day: string;
    promptTokens: number | null;
    completionTokens: number | null;
    latencyMs: number;
    estUsd: number | null;
}

export interface Ledger {
    record(row: LedgerRow): Promise<void>;
    sentToday(provider: string, day: string): Promise<number>;
}

export const utcDay = (date: Date) => date.toISOString().slice(0, 10);

export const msUntilNextUtcDay = (date: Date) => {
    const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
    return next - date.getTime();
};

export class MemoryLedger implements Ledger {
    readonly rows: LedgerRow[] = [];
    async record(row: LedgerRow) {
        this.rows.push(row);
    }
    async sentToday(provider: string, day: string) {
        return this.rows.filter((r) => r.provider === provider && r.day === day && r.outcome !== "network_error").length;
    }
}

export class DbLedger implements Ledger {
    async record(row: LedgerRow) {
        await orm.CallLedger.create(row);
    }
    async sentToday(provider: string, day: string) {
        const result = await orm.CallLedger.where({ provider, day })
            .where((r) => r.outcome.neq("network_error"))
            .aggregate((a) => ({ n: a.count() }));
        return result.n;
    }
}

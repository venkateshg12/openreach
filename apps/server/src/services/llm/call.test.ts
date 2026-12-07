import { describe, expect, it } from "vitest";
import { callModel, callModelText, type CallDeps } from "./call";
import { cacheKey, MemoryCache } from "./cache";
import { MemoryLedger } from "./ledger";
import { RateLimitedError, TransientProviderError, type VisionProvider, type VisionRequest } from "./provider";

/** A scripted provider: answers in order, records every request. Tests never spend quota. */
class ScriptedProvider implements VisionProvider {
    readonly id = "nvidia" as const;
    readonly requests: VisionRequest[] = [];
    constructor(private readonly script: (string | Error)[]) {}
    async complete(request: VisionRequest) {
        this.requests.push(request);
        const next = this.script.shift();
        if (next === undefined) throw new Error("script exhausted");
        if (next instanceof Error) throw next;
        return { text: next, promptTokens: 100, completionTokens: 10, latencyMs: 5, finishReason: "stop" };
    }
}

const base = {
    provider: "nvidia" as const,
    model: "z-ai/glm-5.3-flash",
    messages: [{ role: "user" as const, content: "Is this claim supported by the text?" }],
    promptId: "claim-verify",
    promptVersion: "v1",
    temperature: 0.7,
    sampleIdx: 0,
    purpose: "claims",
    maxTokens: 300,
};

const deps = (provider: ScriptedProvider, limit = 100): CallDeps & { cache: MemoryCache; ledger: MemoryLedger } => ({
    provider,
    cache: new MemoryCache(),
    ledger: new MemoryLedger(),
    dailyLimit: limit,
    now: () => new Date("2026-11-12T10:00:00Z"),
});

describe("callModel", () => {
    it("a repeat call hits the cache and makes no request", async () => {
        const p = new ScriptedProvider(['{"answer":"yes","reason":"ok"}']);
        const d = deps(p);
        const first = await callModel(base, d);
        const second = await callModel(base, d);
        expect(first.kind).toBe("answer");
        expect(second).toMatchObject({ kind: "answer", cached: true, answer: "yes" });
        expect(p.requests).toHaveLength(1);
        expect(d.ledger.rows).toHaveLength(1);
    });

    it("different sample_idx or prompt version never share a cache entry", async () => {
        const p = new ScriptedProvider(['{"answer":"yes","reason":"a"}', '{"answer":"no","reason":"b"}', '{"answer":"no","reason":"c"}']);
        const d = deps(p);
        await callModel(base, d);
        const s1 = await callModel({ ...base, sampleIdx: 1 }, d);
        const conf = await callModel({ ...base, promptVersion: "v2" }, d);
        expect(p.requests).toHaveLength(3);
        expect(s1).toMatchObject({ cached: false, answer: "no" });
        expect(conf).toMatchObject({ cached: false });
        const keys = new Set([
            cacheKey(base),
            cacheKey({ ...base, sampleIdx: 1 }),
            cacheKey({ ...base, promptVersion: "v2" }),
            cacheKey({ ...base, promptId: "other-prompt" }),
            cacheKey({ ...base, temperature: 0 }),
            cacheKey({ ...base, model: "other" }),
            cacheKey({ ...base, provider: "openrouter" }),
            cacheKey({ ...base, messages: [{ role: "user", content: "Another question" }] }),
        ]);
        expect(keys.size).toBe(8);
        // purpose and maxTokens aren't part of the key: the same question is the same answer
        expect(cacheKey({ ...base, purpose: "x2", maxTokens: 50 } as Parameters<typeof cacheKey>[0])).toBe(cacheKey(base));
    });

    it("writes ledger rows with exactly the ledger's fields (the database rejects anything else)", async () => {
        const p = new ScriptedProvider(['{"answer":"yes","reason":"ok"}']);
        const d = deps(p);
        await callModel(base, d);
        expect(Object.keys(d.ledger.rows[0]!).sort()).toEqual(
            ["completionTokens", "day", "estUsd", "latencyMs", "modelId", "outcome", "promptTokens", "provider", "purpose"].sort(),
        );
        expect(d.ledger.rows[0]).toMatchObject({ promptTokens: 100, completionTokens: 10, latencyMs: 5, outcome: "ok" });
    });

    it("a rate limit is not an answer: nothing cached, ledger says rate_limited", async () => {
        const p = new ScriptedProvider([new RateLimitedError(30_000, "429")]);
        const d = deps(p);
        const r = await callModel(base, d);
        expect(r).toEqual({ kind: "rate_limited", retryAfterMs: 30_000 });
        expect(d.cache.size).toBe(0);
        expect(d.ledger.rows.map((x) => x.outcome)).toEqual(["rate_limited"]);
    });

    it("a server error throws for a retry and is never cached", async () => {
        const p = new ScriptedProvider([new TransientProviderError("502", "server_error")]);
        const d = deps(p);
        await expect(callModel(base, d)).rejects.toBeInstanceOf(TransientProviderError);
        expect(d.cache.size).toBe(0);
        expect(d.ledger.rows.map((x) => x.outcome)).toEqual(["server_error"]);
    });

    it("stops before sending when today's quota is spent", async () => {
        const p = new ScriptedProvider(['{"answer":"yes","reason":"ok"}', '{"answer":"yes","reason":"ok"}']);
        const d = deps(p, 1);
        await callModel(base, d);
        const r = await callModel({ ...base, sampleIdx: 1 }, d);
        expect(r.kind).toBe("quota_exhausted");
        if (r.kind === "quota_exhausted") expect(r.retryAfterMs).toBe(14 * 3600 * 1000); // to 00:00 UTC
        expect(p.requests).toHaveLength(1);
    });

    it("an unparseable answer is cached and recorded as unparseable", async () => {
        const p = new ScriptedProvider(["Yes it looks great!"]);
        const d = deps(p);
        const r = await callModel(base, d);
        expect(r).toMatchObject({ kind: "answer", answer: "unparseable", rawText: "Yes it looks great!" });
        expect(d.ledger.rows[0]!.outcome).toBe("unparseable");
    });

    it("sends the messages and maxTokens as given, and keeps the finish reason on a cache hit", async () => {
        const p = new ScriptedProvider(["Plain answer."]);
        const d = deps(p);
        const first = await callModelText({ ...base, maxTokens: 1139 }, d, () => true);
        const second = await callModelText({ ...base, maxTokens: 1139 }, d, () => true);
        expect(p.requests[0]).toMatchObject({ messages: base.messages, maxTokens: 1139, temperature: 0.7 });
        expect(first).toMatchObject({ kind: "text", cached: false, finishReason: "stop", promptTokens: 100 });
        expect(second).toMatchObject({ kind: "text", cached: true, finishReason: "stop", completionTokens: 10 });
    });
});

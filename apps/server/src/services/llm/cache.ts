import crypto from "node:crypto";
import { orm } from "../../prisma/db";

/*
  The model-answer cache. The key includes the prompt id and version, temperature and sample index, so
  repeated samples are separate calls and a changed prompt is a new entry. A hit sends nothing.
 */

export interface CacheKeyParts {
    messages: { role: string; content: string }[];
    model: string;
    provider: string;
    promptId: string;
    promptVersion: string;
    temperature: number;
    sampleIdx: number;
}

const sha256 = (text: string) => crypto.createHash("sha256").update(text).digest("hex");

export const cacheKey = (p: CacheKeyParts): string =>
    sha256(
        JSON.stringify([
            p.provider,
            p.model,
            p.promptId,
            p.promptVersion,
            sha256(JSON.stringify(p.messages.map((m) => [m.role, m.content]))),
            p.temperature,
            p.sampleIdx,
        ]),
    );

export interface CachedAnswer {
    responseText: string;
    promptTokens: number | null;
    completionTokens: number | null;
    finishReason: string | null;
}

export interface AnswerCache {
    get(key: string): Promise<CachedAnswer | null>;
    set(key: string, meta: { provider: string; modelId: string }, value: CachedAnswer): Promise<void>;
}

export class MemoryCache implements AnswerCache {
    private readonly map = new Map<string, CachedAnswer>();
    get size() {
        return this.map.size;
    }
    async get(key: string) {
        return this.map.get(key) ?? null;
    }
    async set(key: string, _meta: { provider: string; modelId: string }, value: CachedAnswer) {
        this.map.set(key, value);
    }
}

export class DbCache implements AnswerCache {
    async get(key: string): Promise<CachedAnswer | null> {
        const row = await orm.ModelCache.where({ key }).first();
        return row
            ? { responseText: row.responseText, promptTokens: row.promptTokens, completionTokens: row.completionTokens, finishReason: row.finishReason }
            : null;
    }
    async set(key: string, meta: { provider: string; modelId: string }, value: CachedAnswer) {
        const existing = await orm.ModelCache.where({ key }).select("key").first();
        if (existing) return; // first answer wins; a cached answer is never replaced
        await orm.ModelCache.create({ key, provider: meta.provider, modelId: meta.modelId, ...value });
    }
}

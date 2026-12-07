import { callModelText, type CallDeps } from "./call";
import { DbCache, type AnswerCache } from "./cache";
import { DbLedger, type Ledger } from "./ledger";
import type { ChatMessage, VisionProvider } from "./provider";
import { dailyLimit, getProvider, modelChain, type ChainModel } from "./providers";

/*
  One generation across the provider chain. Each configured model is tried in order; a rate limit, a
  spent quota, a provider error or an answer that fails `accept` moves on to the next one. Returns
  null when nobody produced an acceptable answer: callers then use their deterministic fallback.
 */

export interface GenerateInput<T> {
    purpose: string;
    promptId: string;
    promptVersion: string;
    messages: ChatMessage[];
    maxTokens: number;
    temperature: number;
    // Different samples are different cache entries ("regenerate" bumps it).
    sampleIdx?: number;
    // Parses and checks the raw text; null rejects it.
    accept: (text: string) => T | null;
}

export interface Generated<T> {
    value: T;
    model: string; // "provider:modelId"
    cached: boolean;
}

export interface GenerateDeps {
    chain?: ChainModel[];
    provider?: (model: ChainModel) => VisionProvider;
    cache?: AnswerCache;
    ledger?: Ledger;
}

const defaultCache = new DbCache();
const defaultLedger = new DbLedger();

export const generate = async <T>(input: GenerateInput<T>, deps: GenerateDeps = {}): Promise<Generated<T> | null> => {
    const chain = deps.chain ?? modelChain();
    for (const model of chain) {
        const callDeps: CallDeps = {
            provider: deps.provider ? deps.provider(model) : getProvider(model.provider),
            cache: deps.cache ?? defaultCache,
            ledger: deps.ledger ?? defaultLedger,
            dailyLimit: dailyLimit(model.provider),
        };
        try {
            const result = await callModelText(
                {
                    provider: model.provider,
                    model: model.modelId,
                    messages: input.messages,
                    promptId: input.promptId,
                    promptVersion: input.promptVersion,
                    temperature: input.temperature,
                    sampleIdx: input.sampleIdx ?? 0,
                    purpose: input.purpose,
                    maxTokens: input.maxTokens,
                },
                callDeps,
                (text) => input.accept(text) !== null,
            );
            if (result.kind !== "text") {
                console.warn(`[llm] ${model.provider} skipped: ${result.kind}`);
                continue;
            }
            const value = input.accept(result.rawText);
            if (value === null) {
                console.warn(`[llm] ${model.provider}:${model.modelId} answer rejected for ${input.purpose}`);
                continue;
            }
            return { value, model: `${model.provider}:${model.modelId}`, cached: result.cached };
        } catch (error) {
            console.warn(`[llm] ${model.provider} failed: ${(error as Error).message}`);
        }
    }
    return null;
};

const FENCE = /```(?:json)?\s*\n?([\s\S]*?)```/;

/**
 * The first JSON object in a model answer. Small models wrap JSON in fences or a sentence, and
 * reasoning models may prefix a <think> block; this finds the object without trusting the prose.
 */
export const extractJsonObject = (text: string): unknown => {
    let body = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    const fenced = FENCE.exec(body);
    if (fenced) body = fenced[1]!.trim();
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
        return JSON.parse(body.slice(start, end + 1));
    } catch {
        return null;
    }
};

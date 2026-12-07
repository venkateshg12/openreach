import { cacheKey, type AnswerCache } from "./cache";
import { msUntilNextUtcDay, utcDay, type CallOutcome, type Ledger } from "./ledger";
import { parseYesNo, type ParsedAnswer } from "./parse";
import { ClientProviderError, RateLimitedError, TransientProviderError, type ChatMessage, type ProviderId, type VisionProvider } from "./provider";

/*
  One model call with the cache, the ledger and the daily quota (C1, C2). Order: cache → quota → send →
  cache → ledger. Rate limits and server errors are never answers and never cached.
 */

export interface CallInput {
    provider: ProviderId;
    model: string;
    messages: ChatMessage[];
    promptId: string;
    promptVersion: string;
    temperature: number;
    sampleIdx: number;
    purpose: string;
    maxTokens: number; // required, no default: a silent default cuts answers off
}

export interface CallDeps {
    provider: VisionProvider;
    cache: AnswerCache;
    ledger: Ledger;
    dailyLimit: number;
    now?: () => Date;
}

type NotAnswered = { kind: "rate_limited"; retryAfterMs: number | null } | { kind: "quota_exhausted"; retryAfterMs: number };

export type CallResult =
    | { kind: "answer"; answer: ParsedAnswer; reason: string | null; rawText: string; cached: boolean; cacheKey: string }
    | NotAnswered;

export interface TextAnswer {
    kind: "text";
    rawText: string;
    cached: boolean;
    cacheKey: string;
    finishReason: string | null;
    promptTokens: number | null;
    completionTokens: number | null;
}

export type TextResult = TextAnswer | NotAnswered;

/** A yes/no question (the study, the checklist): the answer parsed with parseYesNo. */
export const callModel = async (input: CallInput, deps: CallDeps): Promise<CallResult> => {
    const result = await callModelText(input, deps, (text) => parseYesNo(text).answer !== "unparseable");
    if (result.kind !== "text") return result;
    return { kind: "answer", ...parseYesNo(result.rawText), rawText: result.rawText, cached: result.cached, cacheKey: result.cacheKey };
};

/**
 * Any call: returns the raw text. `parses` only decides whether the ledger records "ok" or
 * "unparseable"; the caller parses the text itself.
 */
export const callModelText = async (input: CallInput, deps: CallDeps, parses: (text: string) => boolean): Promise<TextResult> => {
    const now = deps.now ?? (() => new Date());
    const key = cacheKey(input);

    const hit = await deps.cache.get(key);
    if (hit) {
        return {
            kind: "text",
            rawText: hit.responseText,
            cached: true,
            cacheKey: key,
            finishReason: hit.finishReason,
            promptTokens: hit.promptTokens,
            completionTokens: hit.completionTokens,
        };
    }

    const today = now();
    const sent = await deps.ledger.sentToday(input.provider, utcDay(today));
    if (sent >= deps.dailyLimit) return { kind: "quota_exhausted", retryAfterMs: msUntilNextUtcDay(today) };

    const ledgerRow = (outcome: CallOutcome, latencyMs: number, tokens: { promptTokens: number | null; completionTokens: number | null } = { promptTokens: null, completionTokens: null }) =>
        deps.ledger.record({
            provider: input.provider,
            modelId: input.model,
            purpose: input.purpose,
            outcome,
            day: utcDay(today),
            ...tokens,
            latencyMs,
            estUsd: null, // free tier; paid adapters fill a labelled list-price estimate
        });

    try {
        const response = await deps.provider.complete({
            model: input.model,
            prompt: "",
            messages: input.messages,
            temperature: input.temperature,
            maxTokens: input.maxTokens,
        });
        // Cache first: if anything after this fails, a retry finds the answer and never pays twice.
        await deps.cache.set(key, { provider: input.provider, modelId: input.model }, {
            responseText: response.text,
            promptTokens: response.promptTokens,
            completionTokens: response.completionTokens,
            finishReason: response.finishReason,
        });
        await ledgerRow(parses(response.text) ? "ok" : "unparseable", response.latencyMs, {
            promptTokens: response.promptTokens,
            completionTokens: response.completionTokens,
        });
        return {
            kind: "text",
            rawText: response.text,
            cached: false,
            cacheKey: key,
            finishReason: response.finishReason,
            promptTokens: response.promptTokens,
            completionTokens: response.completionTokens,
        };
    } catch (error) {
        if (error instanceof RateLimitedError) {
            await ledgerRow("rate_limited", error.latencyMs);
            return { kind: "rate_limited", retryAfterMs: error.retryAfterMs };
        }
        if (error instanceof TransientProviderError) await ledgerRow(error.outcome, error.latencyMs);
        else if (error instanceof ClientProviderError) await ledgerRow("client_error", error.latencyMs);
        throw error;
    }
};

import {
    GROQ_API_KEY,
    GROQ_DAILY_LIMIT,
    GROQ_MODEL,
    LLM_ORDER,
    LOCAL_BASE_URL,
    LOCAL_MODEL,
    LOCAL_TIMEOUT_MS,
    NVIDIA_API_KEY,
    NVIDIA_DAILY_LIMIT,
    NVIDIA_MODEL,
    OPENROUTER_API_KEY,
    OPENROUTER_DAILY_LIMIT,
    OPENROUTER_MODEL,
} from "../../constants/env";
import { OpenAICompatibleProvider, PROVIDER_BASE_URLS } from "./openai-compatible";
import { PROVIDERS, type ProviderId, type VisionProvider } from "./provider";

/*
  The provider chain. Each entry is one open model behind an OpenAI-compatible endpoint. A provider is
  "configured" when it has a key (hosted) or a base URL (local); unconfigured ones are skipped, so the
  app runs with none of them and drafting falls back to the grounded template.
 */

export interface ChainModel {
    provider: ProviderId;
    modelId: string;
}

/*
  The registry: everything that differs between providers lives in one entry. Adding a provider is one
  entry here plus its id in PROVIDERS; the chain, quotas, cache and ledger code don't change.
 */
interface ProviderSpec {
    apiKey: string; // "" for a keyless local server
    model: string;
    baseUrl: string;
    dailyLimit: number;
    timeoutMs?: number;
    // Extra request fields this provider's model needs.
    extraBody?: Record<string, unknown>;
    // Hosted providers are on when they have a key; a local server is on when it has a URL.
    configured: () => boolean;
}

const hosted = (id: Exclude<ProviderId, "local">, apiKey: string, model: string, dailyLimit: string): ProviderSpec => ({
    apiKey,
    model,
    baseUrl: PROVIDER_BASE_URLS[id],
    dailyLimit: Number(dailyLimit),
    configured: () => Boolean(apiKey),
});

const SPECS: Record<ProviderId, ProviderSpec> = {
    local: {
        apiKey: "",
        model: LOCAL_MODEL,
        baseUrl: LOCAL_BASE_URL || PROVIDER_BASE_URLS.local,
        dailyLimit: Number.MAX_SAFE_INTEGER, // your own machine: no quota
        timeoutMs: Number(LOCAL_TIMEOUT_MS),
        configured: () => Boolean(LOCAL_BASE_URL),
    },
    nvidia: hosted("nvidia", NVIDIA_API_KEY, NVIDIA_MODEL, NVIDIA_DAILY_LIMIT),
    groq: {
        ...hosted("groq", GROQ_API_KEY, GROQ_MODEL, GROQ_DAILY_LIMIT),
        // gpt-oss is a reasoning model. At its default ("medium") effort it sometimes spent the whole
        // token budget thinking and returned an empty answer (seen in the ledger, 2026-12-07); a short
        // email needs little reasoning, and the quality and grounding checks still run on the result.
        // Other Groq models reject this field, so it's only sent for gpt-oss.
        ...(GROQ_MODEL.startsWith("openai/gpt-oss") ? { extraBody: { reasoning_effort: "low" } } : {}),
    },
    openrouter: hosted("openrouter", OPENROUTER_API_KEY, OPENROUTER_MODEL, OPENROUTER_DAILY_LIMIT),
};

export const isConfigured = (id: ProviderId) => SPECS[id].configured();

/** LLM_ORDER parsed: known ids only, duplicates dropped. */
export const parseOrder = (value: string): ProviderId[] => {
    const ids = value.split(",").map((s) => s.trim()).filter((s): s is ProviderId => (PROVIDERS as readonly string[]).includes(s));
    return [...new Set(ids)];
};

/** The configured models, in the order they are tried. */
export const modelChain = (order = LLM_ORDER): ChainModel[] =>
    parseOrder(order).filter(isConfigured).map((provider) => ({ provider, modelId: SPECS[provider].model }));

export const dailyLimit = (id: ProviderId) => SPECS[id].dailyLimit;

export const getProvider = (id: ProviderId): VisionProvider => {
    const spec = SPECS[id];
    if (!spec.configured()) throw new Error(`${id} is not configured`);
    return new OpenAICompatibleProvider(id, spec.apiKey, spec.baseUrl, fetch, spec.timeoutMs, spec.extraBody);
};

/** For the settings page: which providers are on, without revealing keys. */
// A local server is "configured" by its URL alone, so ask it whether it's actually up. Cached for 30s
// so the status endpoint never waits on a dead port more than once in a while.
let localPing: { at: number; up: boolean } | null = null;
const localReachable = async () => {
    if (localPing && Date.now() - localPing.at < 30_000) return localPing.up;
    let up = false;
    try {
        const res = await fetch(`${LOCAL_BASE_URL.replace(/\/$/, "")}/models`, { signal: AbortSignal.timeout(800) });
        up = res.ok;
    } catch {
        up = false;
    }
    localPing = { at: Date.now(), up };
    return up;
};

export const providerStatus = async () =>
    Promise.all(
        parseOrder(LLM_ORDER).map(async (provider) => ({
            provider,
            model: SPECS[provider].model,
            configured: isConfigured(provider) && (provider !== "local" || (await localReachable())),
        })),
    );

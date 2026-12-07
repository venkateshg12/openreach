/*
  The model-provider layer. One OpenAI-compatible client serves every provider: Ollama locally and
  the free tiers of hosted open models. No paid provider is wired in.
 */

// "local": an open model on this machine (Ollama), no key and no daily quota. The rest are free tiers.
export const PROVIDERS = ["local", "groq", "openrouter", "nvidia"] as const;
export type ProviderId = (typeof PROVIDERS)[number];

export interface ChatMessage {
    role: "system" | "user" | "assistant";
    content: string;
}

export interface VisionRequest {
    model: string;
    system?: string;
    prompt: string;
    messages?: ChatMessage[]; // a whole conversation; replaces system + prompt when set
    image?: { mime: "image/png" | "image/jpeg"; base64: string }; // absent for the text-only talker
    temperature: number;
    maxTokens: number;
}

export interface VisionResponse {
    text: string;
    promptTokens: number | null;
    completionTokens: number | null;
    latencyMs: number;
    finishReason: string | null; // "length" means the answer was cut off at maxTokens
}

export interface VisionProvider {
    readonly id: ProviderId;
    complete(request: VisionRequest): Promise<VisionResponse>;
}

/** 429: not an answer. Back off; `retryAfterMs` comes from the provider when it says. */
export class RateLimitedError extends Error {
    constructor(readonly retryAfterMs: number | null, message: string, readonly latencyMs = 0) {
        super(message);
        this.name = "RateLimitedError";
    }
}

/** 5xx or a dropped connection: transient, retry with backoff. Not an answer. */
export class TransientProviderError extends Error {
    constructor(message: string, readonly outcome: "server_error" | "network_error", readonly latencyMs = 0) {
        super(message);
        this.name = "TransientProviderError";
    }
}

/** 4xx other than 429: the request itself is wrong (bad model id, bad key). Don't retry. */
export class ClientProviderError extends Error {
    constructor(readonly status: number, message: string, readonly latencyMs = 0) {
        super(message);
        this.name = "ClientProviderError";
    }
}

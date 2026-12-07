import {
    ClientProviderError,
    RateLimitedError,
    TransientProviderError,
    type ProviderId,
    type VisionProvider,
    type VisionRequest,
    type VisionResponse,
} from "./provider";

export const PROVIDER_BASE_URLS: Record<ProviderId, string> = {
    local: "http://localhost:11434/v1",
    groq: "https://api.groq.com/openai/v1",
    openrouter: "https://openrouter.ai/api/v1",
    nvidia: "https://integrate.api.nvidia.com/v1",
};

type FetchLike = typeof fetch;
const TIMEOUT_MS = 120_000;

const parseRetryAfter = (value: string | null): number | null => {
    if (!value) return null;
    const seconds = Number(value);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const date = Date.parse(value);
    return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
};

/** Chat completions with one image, for any OpenAI-compatible endpoint. */
export class OpenAICompatibleProvider implements VisionProvider {
    constructor(
        readonly id: ProviderId,
        private readonly apiKey: string,
        private readonly baseUrl = PROVIDER_BASE_URLS[id],
        private readonly fetchFn: FetchLike = fetch,
        private readonly timeoutMs = TIMEOUT_MS,
        // Provider-specific request fields, e.g. Groq's reasoning_effort for gpt-oss models.
        private readonly extraBody: Record<string, unknown> = {},
    ) {}

    async complete(request: VisionRequest): Promise<VisionResponse> {
        const messages = request.messages ?? [
            ...(request.system ? [{ role: "system", content: request.system }] : []),
            {
                role: "user",
                content: request.image
                    ? [
                          { type: "text", text: request.prompt },
                          { type: "image_url", image_url: { url: `data:${request.image.mime};base64,${request.image.base64}` } },
                      ]
                    : request.prompt,
            },
        ];
        const started = Date.now();
        let response: Response;
        try {
            response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
                method: "POST",
                // A local server needs no key; never send an empty bearer token.
                headers: this.apiKey ? { authorization: `Bearer ${this.apiKey}`, "content-type": "application/json" } : { "content-type": "application/json" },
                body: JSON.stringify({
                    model: request.model,
                    messages,
                    temperature: request.temperature,
                    max_tokens: request.maxTokens,
                    ...this.extraBody,
                }),
                signal: AbortSignal.timeout(this.timeoutMs),
            });
        } catch (error) {
            throw new TransientProviderError(`${this.id}: ${(error as Error).message}`, "network_error", Date.now() - started);
        }
        const latencyMs = Date.now() - started;
        const body = (await response.json().catch(() => null)) as {
            choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
            usage?: { prompt_tokens?: number; completion_tokens?: number };
            error?: { message?: string; code?: number };
        } | null;

        if (response.status === 429) {
            throw new RateLimitedError(parseRetryAfter(response.headers.get("retry-after")), `${this.id}: rate limited`, latencyMs);
        }
        if (response.status >= 500) {
            throw new TransientProviderError(`${this.id}: HTTP ${response.status}`, "server_error", latencyMs);
        }
        if (!response.ok) {
            throw new ClientProviderError(response.status, `${this.id}: HTTP ${response.status} ${body?.error?.message ?? ""}`.trim(), latencyMs);
        }
        // OpenRouter can answer 200 with an upstream error inside; that is not an answer either.
        if (body?.error) {
            const code = body.error.code ?? 0;
            if (code === 429) throw new RateLimitedError(null, `${this.id}: upstream rate limited`, latencyMs);
            throw new TransientProviderError(`${this.id}: upstream error ${code} ${body.error.message ?? ""}`, "server_error", latencyMs);
        }
        const text = body?.choices?.[0]?.message?.content;
        if (typeof text !== "string") {
            throw new TransientProviderError(`${this.id}: no message content in the answer`, "server_error", latencyMs);
        }
        return {
            text,
            promptTokens: body?.usage?.prompt_tokens ?? null,
            completionTokens: body?.usage?.completion_tokens ?? null,
            latencyMs,
            finishReason: body?.choices?.[0]?.finish_reason ?? null,
        };
    }
}

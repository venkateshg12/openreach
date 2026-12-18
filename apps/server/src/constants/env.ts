
const getEnv = (key: string, defaultValue?: string) => {

    const value = process.env[key] || defaultValue;

    if (value === undefined) {
        throw new Error(`Missing Environment varaible ${key}`)
    }

    return value;
}

export const PORT = getEnv("PORT");
export const CORS_ORIGIN = getEnv("CORS_ORIGIN");
export const DATABASE_URL = getEnv("DATABASE_URL");
export const NODE_ENV = getEnv("NODE_ENV");
export const TRUSTED_PROXY_CIDRS = getEnv("TRUSTED_PROXY_CIDRS", "");
export const REDIS_HOST = getEnv("REDIS_HOST");
// "true" for hosted Redis that only accepts TLS (Redis Cloud, Upstash).
export const REDIS_TLS = getEnv("REDIS_TLS", "false");
export const CACHE_REDIS_TLS = getEnv("CACHE_REDIS_TLS", "false");
export const REDIS_PORT = getEnv("REDIS_PORT");
// Empty for a local passwordless Redis; set both for a hosted one (e.g. Redis Cloud).
export const REDIS_USERNAME = getEnv("REDIS_USERNAME", "");
export const REDIS_PASSWORD = getEnv("REDIS_PASSWORD", "");
export const CACHE_REDIS_HOST = getEnv("CACHE_REDIS_HOST", REDIS_HOST);
export const CACHE_REDIS_PORT = getEnv("CACHE_REDIS_PORT", "6387");
export const CACHE_REDIS_USERNAME = getEnv("CACHE_REDIS_USERNAME", REDIS_USERNAME);
export const CACHE_REDIS_PASSWORD = getEnv("CACHE_REDIS_PASSWORD", REDIS_PASSWORD);
export const CACHE_ENABLED = getEnv("CACHE_ENABLED", "true");
export const CLIENT_URL = getEnv("CLIENT_URL", CORS_ORIGIN.split(",")[0]!.trim());
// The path the browser sees in front of this API's routes when a proxy mounts it under a prefix
// (the hosted client rewrites /api/* to the API, keeping cookies first-party). Cookie paths need it.
export const COOKIE_PATH_PREFIX = getEnv("COOKIE_PATH_PREFIX", "").replace(/\/$/, "");
if (COOKIE_PATH_PREFIX && !/^\/[A-Za-z0-9/_-]*$/.test(COOKIE_PATH_PREFIX)) {
    throw new Error(`COOKIE_PATH_PREFIX must be empty or a path starting with "/" (got "${COOKIE_PATH_PREFIX}")`);
}
export const ENABLE_QUEUE_DASHBOARD = getEnv("ENABLE_QUEUE_DASHBOARD", "false");
export const QUEUE_DASHBOARD_USER = getEnv("QUEUE_DASHBOARD_USER", "");
export const QUEUE_DASHBOARD_PASSWORD = getEnv("QUEUE_DASHBOARD_PASSWORD", "");
export const JWT_SECRET = getEnv("JWT_SECRET");
export const JWT_REFRESH_SECRET = getEnv("JWT_REFRESH_SECRET");
const MIN_JWT_SECRET_LENGTH = 32;

if (JWT_SECRET.length < MIN_JWT_SECRET_LENGTH || JWT_REFRESH_SECRET.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
        `JWT_SECRET and JWT_REFRESH_SECRET must each be at least ${MIN_JWT_SECRET_LENGTH} characters (generate with: openssl rand -hex 32)`
    );
}

if (JWT_SECRET === JWT_REFRESH_SECRET) {
    throw new Error("JWT_SECRET and JWT_REFRESH_SECRET must be different values");
}
// Optional: Google sign-in stays off without it. The same OAuth client connects Gmail.
export const GOOGLE_CLIENT_ID = getEnv("GOOGLE_CLIENT_ID", "");
export const GOOGLE_CLIENT_SECRET = getEnv("GOOGLE_CLIENT_SECRET", "");
// Runs the workers inside the API, for a single free-tier web service.
export const RUN_WORKER_IN_API = getEnv("RUN_WORKER_IN_API", "false");

// ---- Models. Tried in LLM_ORDER; a provider with no key (or no base URL, for local) is skipped, and
// when none answers, drafting falls back to the grounded template. Nothing here is required.
export const LLM_ORDER = getEnv("LLM_ORDER", "local,groq,openrouter,nvidia");
// Ollama's OpenAI-compatible endpoint, e.g. http://localhost:11434/v1. Empty: off.
export const LOCAL_BASE_URL = getEnv("LOCAL_BASE_URL", "");
export const LOCAL_MODEL = getEnv("LOCAL_MODEL", "qwen2.5:3b");
export const LOCAL_TIMEOUT_MS = getEnv("LOCAL_TIMEOUT_MS", "180000");
export const GROQ_API_KEY = getEnv("GROQ_API_KEY", "");
export const GROQ_MODEL = getEnv("GROQ_MODEL", "openai/gpt-oss-20b");
export const OPENROUTER_API_KEY = getEnv("OPENROUTER_API_KEY", "");
export const OPENROUTER_MODEL = getEnv("OPENROUTER_MODEL", "openrouter/free");
export const NVIDIA_API_KEY = getEnv("NVIDIA_API_KEY", "");
export const NVIDIA_MODEL = getEnv("NVIDIA_MODEL", "meta/llama-3.1-8b-instruct");
// Requests per UTC day per hosted provider, below each free tier's cap.
export const GROQ_DAILY_LIMIT = getEnv("GROQ_DAILY_LIMIT", "1000");
export const OPENROUTER_DAILY_LIMIT = getEnv("OPENROUTER_DAILY_LIMIT", "45");
export const NVIDIA_DAILY_LIMIT = getEnv("NVIDIA_DAILY_LIMIT", "500");
// Local sentence embeddings (Transformers.js, downloaded once, no key). "false" turns semantic match off.
export const EMBEDDINGS_ENABLED = getEnv("EMBEDDINGS_ENABLED", "true");

// ---- Sending. self_only rewrites every recipient to the user's own connected Gmail address: the
// assignment forbids emailing real founders. "live" is refused unless ALLOW_LIVE_SEND=yes-i-am-sure.
export const SEND_MODE = getEnv("SEND_MODE", "self_only");
export const ALLOW_LIVE_SEND = getEnv("ALLOW_LIVE_SEND", "");
export const DAILY_SEND_CAP = getEnv("DAILY_SEND_CAP", "25");
// Gmail connect callback, registered on the OAuth client exactly as written here.
export const GMAIL_REDIRECT_URI = getEnv("GMAIL_REDIRECT_URI", "http://localhost:5300/gmail/callback");
// 32 bytes hex (openssl rand -hex 32). Encrypts stored Gmail refresh tokens. Required to connect Gmail.
export const TOKEN_ENCRYPTION_KEY = getEnv("TOKEN_ENCRYPTION_KEY", "");
// Optional app sender for account emails (verification, reset) through the Gmail API.
export const GMAIL_SENDER_REFRESH_TOKEN = getEnv("GMAIL_SENDER_REFRESH_TOKEN", "");
export const GMAIL_SENDER_EMAIL = getEnv("GMAIL_SENDER_EMAIL", "");

// Live mode only: the least time between two real emails from one user, so a batch doesn't go out in a burst.
export const LIVE_SEND_GAP_SECONDS = getEnv("LIVE_SEND_GAP_SECONDS", "90");

if (SEND_MODE !== "self_only" && !(SEND_MODE === "live" && ALLOW_LIVE_SEND === "yes-i-am-sure")) {
    throw new Error('SEND_MODE must be "self_only" (or "live" with ALLOW_LIVE_SEND=yes-i-am-sure)');
}
if (SEND_MODE === "live") console.warn("[send] LIVE MODE: emails go to real founders. Set SEND_MODE=self_only to stop.");

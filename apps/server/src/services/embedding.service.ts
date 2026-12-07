import { EMBEDDINGS_ENABLED } from "../constants/env";

/*
  Local sentence embeddings with Transformers.js (all-MiniLM-L6-v2, int8, ~23 MB, CPU). The model is
  downloaded once on first use and cached on disk; no key, no network after that. Vectors are
  L2-normalised, so cosine similarity is a dot product. When disabled or the model can't load,
  callers get null and matching runs on the explicit signals only.
 */

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";

type Extractor = (texts: string[], options: { pooling: "mean"; normalize: boolean }) => Promise<{ tolist(): number[][] }>;

let extractor: Promise<Extractor | null> | null = null;

const load = (): Promise<Extractor | null> => {
    if (EMBEDDINGS_ENABLED !== "true") return Promise.resolve(null);
    extractor ??= import("@huggingface/transformers")
        .then(async ({ pipeline }) => (await pipeline("feature-extraction", MODEL_ID, { dtype: "q8" })) as unknown as Extractor)
        .catch((error: Error) => {
            console.warn(`[embeddings] off: ${error.message}`);
            return null;
        });
    return extractor;
};

/** One vector per text, or null when embeddings are unavailable. */
export const embed = async (texts: string[]): Promise<number[][] | null> => {
    const model = await load();
    if (!model || texts.length === 0) return model ? [] : null;
    const output = await model(texts, { pooling: "mean", normalize: true });
    // 4 decimals is plenty for ranking and keeps the Json column small.
    return output.tolist().map((vector) => vector.map((x) => Math.round(x * 1e4) / 1e4));
};

export const cosine = (a: number[], b: number[]): number => {
    let dot = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) dot += a[i]! * b[i]!;
    return dot;
};

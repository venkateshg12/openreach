/*
  Strict answer parsing (spec B8.3). The whole reply must be one JSON object, optionally inside a single
  ```json fence, with "answer" exactly "yes", "no" or "unclear". Anything else is "unparseable": it is
  reported and never counted as yes or no. Prose around the JSON is not searched for an answer.
 */

export type ParsedAnswer = "yes" | "no" | "unclear" | "unparseable";

const FENCE = /^```(?:json)?\s*\n([\s\S]*?)\n?```$/;

export const parseYesNo = (text: string): { answer: ParsedAnswer; reason: string | null } => {
    let body = text.trim();
    const fenced = FENCE.exec(body);
    if (fenced) body = fenced[1]!.trim();
    if (!body.startsWith("{") || !body.endsWith("}")) return { answer: "unparseable", reason: null };
    let value: unknown;
    try {
        value = JSON.parse(body);
    } catch {
        return { answer: "unparseable", reason: null };
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) return { answer: "unparseable", reason: null };
    const { answer, reason } = value as { answer?: unknown; reason?: unknown };
    if (answer !== "yes" && answer !== "no" && answer !== "unclear") return { answer: "unparseable", reason: null };
    return { answer, reason: typeof reason === "string" ? reason : null };
};

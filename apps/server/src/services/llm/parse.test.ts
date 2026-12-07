import { describe, expect, it } from "vitest";
import { parseYesNo } from "./parse";

describe("parseYesNo", () => {
    it.each([
        ['{"answer": "yes", "reason": "LED in row 12"}', "yes"],
        ['{"answer":"no","reason":"reversed"}', "no"],
        ['  {"answer": "unclear", "reason": "blurry"}\n', "unclear"],
        ['```json\n{"answer": "yes", "reason": "ok"}\n```', "yes"],
    ])("accepts strict JSON %j", (text, answer) => {
        expect(parseYesNo(text).answer).toBe(answer);
    });

    it.each([
        "Yes, the LED is placed correctly.",
        '{"answer": "Yes"}',
        '{"answer": "maybe", "reason": "x"}',
        'Sure! {"answer": "yes", "reason": "ok"}',
        '{"answer": "yes", "reason": "ok"} and also no',
        "",
        "[]",
        '{"reason": "no answer field"}',
    ])("anything else is unparseable, never yes: %j", (text) => {
        expect(parseYesNo(text).answer).toBe("unparseable");
    });
});

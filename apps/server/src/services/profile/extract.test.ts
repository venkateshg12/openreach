import { extractedProfileSchema } from "@repo/types";
import { describe, expect, it } from "vitest";
import { dropNulls } from "../profile.service";

// The shape a model returns when it follows the prompt's "use null when unknown" rule.
const MODEL_ANSWER = {
    fullName: "Ananya Sharma",
    headline: "Backend engineer",
    location: null,
    education: [{ institution: "IIT Bombay", degree: null, field: "Computer Science", startYear: 2022, endYear: null }],
    experience: [{ company: "Razorpay", title: "Intern", startYear: null, endYear: 2025, description: null }],
    skills: ["Go", null, "PostgreSQL"],
    interests: [],
    targetRoles: null,
};

describe("CV extraction: null means unknown", () => {
    it("rejects a raw answer with a null text field (the bug)", () => {
        expect(extractedProfileSchema.safeParse(MODEL_ANSWER).success).toBe(false);
    });

    it("accepts it once nulls are dropped, keeping every real fact", () => {
        const parsed = extractedProfileSchema.safeParse(dropNulls(MODEL_ANSWER));
        expect(parsed.success).toBe(true);
        const p = parsed.data!;
        expect(p.location).toBe("");
        expect(p.education?.[0]).toMatchObject({ institution: "IIT Bombay", degree: "", startYear: 2022 });
        expect(p.experience?.[0]).toMatchObject({ company: "Razorpay", description: "", endYear: 2025 });
        expect(p.skills).toEqual(["Go", "PostgreSQL"]);
        expect(p.targetRoles).toEqual([]);
    });
});

import { extractedProfileSchema } from "@repo/types";
import { describe, expect, it } from "vitest";
import { dropNulls, keepOnlyGrounded, tidyExtraction } from "../profile.service";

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

describe("CV extraction: projects, achievements and email", () => {
    const CV = "Asha Rao\nasha@example.com\nPROJECTS\nTaskBoard — a task app\nACHIEVEMENTS\nWinner, Smart India Hackathon 2024\n\nLinks in this PDF:\nhttps://github.com/asha/taskboard";

    it("drops a project with no name and trims long entries instead of rejecting the whole answer", () => {
        const answer = {
            fullName: "Asha Rao",
            email: "not an email",
            education: [{ institution: "ABC Institute" }],
            projects: [{ description: "no name" }, { name: "TaskBoard", description: "x".repeat(1700), tech: ["React", "y".repeat(50)], link: "github.com/asha/taskboard" }],
            achievements: ["Winner, Smart India Hackathon 2024", "z".repeat(250), ""],
        };
        const parsed = extractedProfileSchema.safeParse(tidyExtraction(dropNulls(answer)));
        expect(parsed.success).toBe(true);
        const p = parsed.data!;
        expect(p.email).toBe("");
        expect(p.projects).toHaveLength(1);
        expect(p.projects?.[0]).toMatchObject({ name: "TaskBoard", tech: ["React", "y".repeat(40)], link: "https://github.com/asha/taskboard" });
        expect(p.projects?.[0]?.description).toHaveLength(1500);
        expect(p.achievements).toEqual(["Winner, Smart India Hackathon 2024", "z".repeat(200)]);
    });

    it("keeps only projects, links and an email that appear in the CV text", () => {
        const p = keepOnlyGrounded(
            {
                fullName: "Asha Rao",
                email: "asha@example.com",
                projects: [
                    { name: "TaskBoard", description: "", tech: [], link: "https://github.com/asha/taskboard" },
                    { name: "Famous App", description: "", tech: [], link: "" },
                    { name: "taskboard", description: "", tech: [], link: "https://made-up.example.com" },
                ],
            },
            CV,
        );
        expect(p.email).toBe("asha@example.com");
        expect(p.projects?.map((x) => [x.name, x.link])).toEqual([
            ["TaskBoard", "https://github.com/asha/taskboard"],
            ["taskboard", ""],
        ]);
        expect(keepOnlyGrounded({ fullName: "Asha Rao", email: "someone@else.com" }, CV).email).toBe("");
    });

    it("keeps only certificates whose name is in the CV, and fits them to the schema", () => {
        const cv = "Asha Rao\nCERTIFICATIONS\nAWS Certified Cloud Practitioner\nGoogle Data Analytics";
        const p = keepOnlyGrounded({ fullName: "Asha Rao", certifications: ["AWS Certified  Cloud Practitioner", "Google Cloud Professional Architect"] }, cv);
        expect(p.certifications).toEqual(["AWS Certified  Cloud Practitioner"]);
        const tidy = extractedProfileSchema.parse(tidyExtraction({ fullName: "Asha", certifications: ["Google Data Analytics", "c".repeat(250), "", 7] }));
        expect(tidy.certifications).toEqual(["Google Data Analytics", "c".repeat(200)]);
    });
});

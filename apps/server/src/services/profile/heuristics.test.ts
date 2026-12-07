import { describe, expect, it } from "vitest";
import { heuristicExtract } from "./heuristics";

const DEMO = "Ananya Sharma\nBengaluru, India · ananya.demo@example.com · github.com/ananya-demo\nFinal-year Computer Science student building backend and ML systems\nEducation\nIndian Institute of Technology Bombay — B.Tech, Computer Science and Engineering,\n2022 – 2026\nExperience\nRazorpay — Software Engineering Intern, 2025\nBuilt a reconciliation service for payment webhooks in Go and PostgreSQL; cut retries by 30%.\nPostman — Backend Intern, 2024\nWorked on API monitoring alerts using Node.js, TypeScript and Kafka.\nProjects\ntinyRAG — retrieval-augmented QA over course notes with Python, PyTorch and pgvector.\nSkills\nTypeScript, Node.js, Go, Python, PostgreSQL, Redis, Kafka, Docker, React, PyTorch\nInterests\nDeveloper tools, fintech infrastructure, LLM applications, open source";

describe("heuristicExtract", () => {
    it("reads a sectioned CV", () => {
        const p = heuristicExtract(DEMO);
        expect(p.fullName).toBe("Ananya Sharma");
        expect(p.location).toBe("Bengaluru");
        expect(p.headline).toMatch(/^Final-year/);
        expect(p.education).toEqual([
            expect.objectContaining({ institution: "Indian Institute of Technology Bombay", degree: "B.Tech", field: "Computer Science and Engineering", startYear: 2022, endYear: 2026 }),
        ]);
        expect(p.experience?.map((e) => [e.company, e.title, e.startYear])).toEqual([
            ["Razorpay", "Software Engineering Intern", 2025],
            ["Postman", "Backend Intern", 2024],
        ]);
        expect(p.experience?.[0]?.description).toMatch(/^Built a reconciliation/);
        expect(p.skills).toEqual(expect.arrayContaining(["TypeScript", "Kafka", "PyTorch"]));
        expect(p.interests).toEqual(["Developer tools", "fintech infrastructure", "LLM applications", "open source"]);
    });

    it("handles 'Title at Company' and pipe-separated entries", () => {
        const p = heuristicExtract("Ravi Kumar\nravi@example.com\nWORK EXPERIENCE\nSDE Intern at Zerodha (2023 - 2024)\nFreshworks | Product Intern | 2022\nEDUCATION\nNIT Trichy, B.E. Mechanical, 2019 - 2023");
        expect(p.experience?.map((e) => [e.company, e.title])).toEqual([["Zerodha", "SDE Intern"], ["Freshworks", "Product Intern"]]);
        expect(p.education?.[0]).toMatchObject({ institution: "NIT Trichy", startYear: 2019, endYear: 2023 });
    });

    it("does not invent experience from prose", () => {
        const p = heuristicExtract("Asha\nExperience\nI enjoy building things and have worked on many side projects since 2020.");
        expect(p.experience).toEqual([]);
    });
});

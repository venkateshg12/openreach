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

    it("reads email, projects and achievements, and keeps the PDF's link list out of sections", () => {
        const p = heuristicExtract(
            "Asha Rao\nasha.rao@example.com | Bengaluru\nPROJECTS\nTaskBoard | Team task app Live GitHub\nReact, Express\n• Built live updates for 40 users.\nACHIEVEMENTS\n• Winner, Smart India Hackathon 2024\n• Top 5% in the national olympiad,\nout of 20,000 students\n\nLinks in this PDF:\nhttps://taskboard.example.com\nhttps://github.com/asha/taskboard",
        );
        expect(p.email).toBe("asha.rao@example.com");
        expect(p.projects).toEqual([
            { name: "TaskBoard", description: "Team task app\nBuilt live updates for 40 users.", tech: ["React", "Express"], link: "https://github.com/asha/taskboard" },
        ]);
        expect(p.achievements).toEqual(["Winner, Smart India Hackathon 2024", "Top 5% in the national olympiad, out of 20,000 students"]);
    });

    it("finds no achievements when the CV has no such section", () => {
        expect(heuristicExtract(DEMO).achievements).toEqual([]);
    });

    it("reads certificate names only, without issuer or year, and none when there's no section", () => {
        const p = heuristicExtract(
            "Asha Rao\nasha.rao@example.com\nCERTIFICATIONS\n• AWS Certified Cloud Practitioner – Amazon Web Services, 2024\n• Meta Front-End Developer (2023)\n• Google Data Analytics\nSKILLS\nReact, Go",
        );
        expect(p.certifications).toEqual(["AWS Certified Cloud Practitioner", "Meta Front-End Developer", "Google Data Analytics"]);
        expect(p.skills).toEqual(expect.arrayContaining(["React"]));
        expect(heuristicExtract(DEMO).certifications).toEqual([]);
    });

    it("keeps every point under a job, one per line, joining a wrapped line", () => {
        const p = heuristicExtract(
            "Asha Rao\nEXPERIENCE\nBytesfer — Full Stack Developer Intern, 2025\n• Develop REST APIs in Node.js and Express.js for an analytics platform,\ncollecting visitor data in MySQL.\n• Build NestJS controllers for the Scrum tool and LMS.\n• Debug frontend and backend issues in an agile Scrum team.",
        );
        expect(p.experience?.[0]?.description).toBe(
            "Develop REST APIs in Node.js and Express.js for an analytics platform, collecting visitor data in MySQL.\nBuild NestJS controllers for the Scrum tool and LMS.\nDebug frontend and backend issues in an agile Scrum team.",
        );
    });
});

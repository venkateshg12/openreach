import { describe, expect, it } from "vitest";
import { cvLinks, cvProjects, displayName, profileProjects, mostRelevantProject, senderStatus, shortCompany, urlsIn } from "./cv";

const CV = `VENKATESH GURUGUBELLI
+91 8985281956 | dev@example.com | linkedin.com/in/venkatesh-g | github.com/venkatesh-g |
Experience
Full Stack Developer Intern September 2025 – Present
Bytesfer Solutions Remote
• Develop REST APIs in Node.js and Express.js for an analytics platform.
Projects
RelayDesk | Multi-tenant Live Chat Helpdesk Live GitHub
TypeScript, Express.js, Socket.IO, PostgreSQL, Redis
• Built a multi-tenant live chat helpdesk with Express, Socket.IO, PostgreSQL and Next.js, pairing an embeddable
website widget with a real-time shared inbox.
• Guaranteed in-order delivery via per-conversation sequence numbers.
Plano | AI-Powered Collaborative System Design Workspace Live GitHub
TypeScript, Next.js, Trigger.dev, Gemini
• Built a real-time collaborative system-design workspace where an AI agent turns prompts into diagrams.
Technical Skills
Languages: TypeScript, Python

Links in this PDF:
https://github.com/venkatesh-g/relaydesk
https://relaydesk.vercel.app
https://github.com/venkatesh-g/plano
https://github.com/venkatesh-g`;

describe("cv facts", () => {
    it("finds profile links and ignores technology names that look like domains", () => {
        const links = cvLinks(CV);
        expect(links.github).toBe("github.com/venkatesh-g");
        expect(links.linkedin).toBe("linkedin.com/in/venkatesh-g");
        expect(urlsIn("We use Socket.IO and Trigger.dev with Node.js")).toEqual([]);
        expect(urlsIn("mail me at dev@example.com")).toEqual([]);
    });
    it("parses projects with tagline, tech, joined bullets, and the repo link", () => {
        const [relay, plano] = cvProjects(CV);
        expect(relay).toMatchObject({ name: "RelayDesk", tagline: "Multi-tenant Live Chat Helpdesk", link: "github.com/venkatesh-g/relaydesk" });
        expect(relay!.tech).toEqual(["TypeScript", "Express.js", "Socket.IO", "PostgreSQL", "Redis"]);
        expect(relay!.points).toHaveLength(2);
        expect(relay!.points[0]).toContain("real-time shared inbox."); // the wrapped line is joined
        expect(plano).toMatchObject({ name: "Plano", link: "github.com/venkatesh-g/plano" });
    });
    it("pairs links by position when a repo is named differently from its project", () => {
        const text = CV.replace(/Links in this PDF:[\s\S]*$/, "") + `Links in this PDF:
https://github.com/venkatesh-g
https://live-one.vercel.app/
https://github.com/venkatesh-g/chat-repo
https://live-two.vercel.app/
https://github.com/venkatesh-g/design-repo`;
        expect(cvProjects(text).map((p) => p.link)).toEqual(["github.com/venkatesh-g/chat-repo", "github.com/venkatesh-g/design-repo"]);
    });
    it("reads projects written on one line each, with no bullets (the demo CV)", () => {
        const text = "Projects\ntinyRAG — retrieval-augmented QA over course notes with Python and pgvector.\nQueue Lab – a retrying job queue in Go.\nSkills\nGo, Python";
        expect(cvProjects(text).map((p) => [p.name, p.points[0]])).toEqual([
            ["tinyRAG", "Retrieval-augmented QA over course notes with Python and pgvector."],
            ["Queue Lab", "A retrying job queue in Go."],
        ]);
    });
    it("stops at the next section and gives no project when there is no Projects heading", () => {
        expect(cvProjects(CV)).toHaveLength(2);
        expect(cvProjects("Experience\nIntern at Acme")).toEqual([]);
    });
    it("leaves the link empty when the CV has none for a project", () => {
        expect(cvProjects(CV.replace(/Links in this PDF:[\s\S]*$/, ""))[0]!.link).toBeNull();
    });
    it("picks a project for the template fallback by shared words", () => {
        const projects = cvProjects(CV);
        expect(mostRelevantProject(projects, "AI collaborative design tool for teams")?.name).toBe("Plano");
        expect(mostRelevantProject([], "anything")).toBeNull();
    });
    it("reads the status from the parsed CV", () => {
        expect(senderStatus([], [{ title: "Full Stack Developer Intern", endYear: null }])).toBe("intern");
        expect(senderStatus([], [{ title: "Backend Engineer", endYear: null }])).toBe("employed");
        expect(senderStatus([{ endYear: 2027 }], [{ title: "Intern", endYear: 2024 }], 2026)).toBe("student");
        expect(senderStatus([{ endYear: 2020 }], [], 2026)).toBe("unknown");
    });
    it("drops legal suffixes from a company name", () => {
        expect(shortCompany("Bytesfer Solutions (OPC) Pvt. Ltd.")).toBe("Bytesfer Solutions");
        expect(shortCompany("Acme Private Limited")).toBe("Acme");
        expect(shortCompany("Razorpay")).toBe("Razorpay");
    });
    it("title-cases an all-caps name", () => {
        expect(displayName("VENKATESH GURUGUBELLI")).toBe("Venkatesh Gurugubelli");
        expect(displayName("Ravi Kumar")).toBe("Ravi Kumar");
    });
});

describe("profileProjects", () => {
    const CV = "PROJECTS\nTaskBoard | Team task app\nReact, Express\n• Built live updates.";

    it("uses the saved projects, split into points, with the link in the CV's style", () => {
        expect(profileProjects([{ name: "Notes", description: "Shared notes. Works offline! Syncs later.  Fourth. Fifth.", tech: ["Vue"], link: "https://github.com/me/notes/" }], CV)).toEqual([
            { name: "Notes", tagline: "", tech: ["Vue"], points: ["Shared notes.", "Works offline!", "Syncs later.", "Fourth."], link: "github.com/me/notes" },
        ]);
    });

    it("treats each line of a description as one point, even with several sentences in it", () => {
        const [p] = profileProjects([{ name: "Plano", description: "• Built a workspace. Teams edit live.\nDesigned a fallback chain.\n\nWrote 120 tests." }], CV);
        expect(p!.points).toEqual(["Built a workspace. Teams edit live.", "Designed a fallback chain.", "Wrote 120 tests."]);
    });

    it("respects an empty saved list: the user removed every project", () => {
        expect(profileProjects([], CV)).toEqual([]);
    });

    it("reads the CV text for profiles saved before projects had a field", () => {
        expect(profileProjects(null, CV).map((p) => p.name)).toEqual(["TaskBoard"]);
    });
});

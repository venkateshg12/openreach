import { describe, expect, it } from "vitest";
import { joinWrappedBullets } from "./reflow";

// Lines as pdfToText gives them for a real one-page CV: each bullet wraps at the page edge.
const CV = [
    "Experience",
    "Full Stack Developer Intern September 2025 – Present",
    "Acme Remote",
    "• Developed REST APIs in Node.js and Express.js for a website-tracking analytics platform, collecting, storing and",
    "querying visitor tracking data in MySQL.",
    "• Implemented features across the company’s Scrum project management tool and LMS platform, building REST APIs",
    "and NestJS controllers and services.",
    "Projects",
    "Plano | AI-Powered Collaborative System Design Workspace Live GitHub",
    "TypeScript, Next.js, Express.js, PostgreSQL, Redis",
    "• Built a real-time collaborative system-design workspace with Next.js, Express and Liveblocks, where an AI agent",
    "turns plain-English prompts into architecture diagrams that teams edit together live.",
    "• Guaranteed message order and exactly-once delivery using per-conversation sequence numbers assigned under a row",
    "lock, client message IDs with a unique index, and sync-then-replay after reconnects; verified 50 concurrent sends from",
    "5 sockets arrive in order on every client.",
    "• Built the agent inbox with live presence, typing indicators and one-click assignment, using atomic conditional updates",
    "LLM-powered review so two agents can never claim the same chat, and workspace-scoped database constraints so each its",
    "own data.",
    "RelayDesk | Multi-tenant Live Chat Helpdesk Live GitHub",
    "TypeScript, Express.js, Socket.IO",
].join("\n");

describe("joinWrappedBullets", () => {
    const lines = joinWrappedBullets(CV).split("\n");

    it("makes every bullet one line, however many lines it wrapped onto", () => {
        const bullets = lines.filter((l) => l.startsWith("•"));
        expect(bullets).toHaveLength(5);
        expect(bullets[0]).toBe("• Developed REST APIs in Node.js and Express.js for a website-tracking analytics platform, collecting, storing and querying visitor tracking data in MySQL.");
        expect(bullets[3]).toMatch(/sends from 5 sockets arrive in order on every client\.$/);
        // A wrapped line that starts with a capital (a name like "LLM") still joins.
        expect(bullets[4]).toMatch(/updates LLM-powered review .* own data\.$/);
    });

    it("keeps headings, titles and tech lines after a bullet on their own lines", () => {
        expect(lines).toContain("Projects");
        expect(lines).toContain("Plano | AI-Powered Collaborative System Design Workspace Live GitHub");
        expect(lines).toContain("RelayDesk | Multi-tenant Live Chat Helpdesk Live GitHub");
        expect(lines).toContain("TypeScript, Express.js, Socket.IO");
        expect(lines).toHaveLength(13);
    });

    it("leaves text without bullets, and short unwrapped bullets, as they are", () => {
        const plain = "Asha Rao\nBengaluru\nEducation\nIIT Madras";
        expect(joinWrappedBullets(plain)).toBe(plain);
        const short = "• Built a CLI.\n• Wrote docs.\nSkills\nGo, Rust";
        expect(joinWrappedBullets(short)).toBe(short);
    });

    it("joins a lowercase continuation even when the wrapped line is short", () => {
        expect(joinWrappedBullets("• Built the first version of a long feature end to end\n• Led a team of three,\nshipping weekly.")).toBe(
            "• Built the first version of a long feature end to end\n• Led a team of three, shipping weekly.",
        );
    });

    it("never touches the PDF link list", () => {
        const text = "• Built openReach, a very long project description that wraps onto the next line at the edge\nLinks in this PDF:\nhttps://github.com/a\nhttps://github.com/b";
        expect(joinWrappedBullets(text).split("\n").slice(-3)).toEqual(["Links in this PDF:", "https://github.com/a", "https://github.com/b"]);
    });
});

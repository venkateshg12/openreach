import { describe, expect, it } from "vitest";
import { senderLinks } from "../draft/cv";
import { cvProfileLinks, platformOf } from "./links";

describe("cvProfileLinks", () => {
    it("reads links written out in the header", () => {
        const cv = "Asha Rao\nasha@example.com | github.com/asha-rao | linkedin.com/in/asha-rao | www.asharao.dev\nEDUCATION\nABC Institute";
        expect(cvProfileLinks(cv, "Asha Rao")).toEqual([
            { label: "GitHub", url: "https://github.com/asha-rao" },
            { label: "LinkedIn", url: "https://linkedin.com/in/asha-rao" },
            { label: "Portfolio", url: "https://asharao.dev" },
        ]);
    });

    it("reads hyperlinks hidden behind words, and leaves project links out", () => {
        const cv = [
            "Asha Rao",
            "Portfolio | LinkedIn | GitHub | Medium | X",
            "PROJECTS",
            "TaskBoard | Team task app Live GitHub",
            "",
            "Links in this PDF:",
            "https://asharao.vercel.app/",
            "https://www.linkedin.com/in/asha-rao/",
            "https://github.com/asha-rao",
            "https://medium.com/@asharao",
            "https://x.com/asharao",
            "https://taskboard.vercel.app",
            "https://github.com/asha-rao/taskboard",
        ].join("\n");
        expect(cvProfileLinks(cv, "Asha Rao")).toEqual([
            { label: "Portfolio", url: "https://asharao.vercel.app" },
            { label: "LinkedIn", url: "https://linkedin.com/in/asha-rao" },
            { label: "GitHub", url: "https://github.com/asha-rao" },
            { label: "Medium", url: "https://medium.com/@asharao" },
            { label: "X (Twitter)", url: "https://x.com/asharao" },
        ]);
    });

    it("finds nothing in a CV without links", () => {
        expect(cvProfileLinks("Asha Rao\nEDUCATION\nABC Institute", "Asha Rao")).toEqual([]);
    });

    it("tells profiles from repositories and posts", () => {
        expect(platformOf("https://github.com/asha")).toBe("GitHub");
        expect(platformOf("https://github.com/asha/repo")).toBeNull();
        expect(platformOf("https://asha.medium.com")).toBe("Medium");
        expect(platformOf("https://leetcode.com/u/asha/")).toBe("LeetCode");
    });
});

describe("senderLinks", () => {
    it("uses the saved links, and none when the user removed them", () => {
        const cv = "github.com/old-user";
        expect(senderLinks([{ label: "GitHub", url: "https://github.com/asha/" }, { label: "LinkedIn", url: "https://www.linkedin.com/in/asha" }], cv)).toEqual({
            github: "github.com/asha",
            linkedin: "linkedin.com/in/asha",
        });
        expect(senderLinks([], cv)).toEqual({ github: null, linkedin: null });
        expect(senderLinks(null, cv).github).toBe("github.com/old-user");
    });
});

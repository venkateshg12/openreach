import { describe, expect, it } from "vitest";
import { disallowed, inferFormat, namedPatterns, pageText, patternOf } from "./siteFormat";

describe("patternOf", () => {
    it("names the pattern that turns a name into a local part", () => {
        expect(patternOf("rahul", "Rahul Sharma")).toBe("first");
        expect(patternOf("rahul.sharma", "Rahul Sharma")).toBe("first.last");
        expect(patternOf("rsharma", "Mr. Rahul K. Sharma")).toBe("flast");
        expect(patternOf("sharma", "Rahul Sharma")).toBeNull(); // last@ isn't a pattern we build
    });
});

describe("namedPatterns", () => {
    it("reads a grievance officer's format and ignores shared inboxes", () => {
        const text = pageText(`
          <h2>Grievance Officer</h2><p>Name: Mr. Rahul Sharma<br>Email: <a href="mailto:rahul.sharma@acme.in">write to us</a></p>
          <p>For support, email support@acme.in or hello@acme.in</p>`);
        expect(namedPatterns(text, "acme.in")).toEqual(["first.last"]);
    });

    it("finds the name inside a longer capitalised run", () => {
        expect(namedPatterns("Grievance Officer Priya Nair priya@acme.in", "acme.in")).toEqual(["first"]);
    });

    it("undoes [at] / [dot] obfuscation", () => {
        expect(namedPatterns(pageText("Contact Anil Kumar: akumar [at] acme [dot] in"), "acme.in")).toEqual(["flast"]);
    });

    it("never guesses a format for an address no nearby name explains", () => {
        expect(namedPatterns("Write to xyz123@acme.in for anything.", "acme.in")).toEqual([]);
        expect(namedPatterns("Rahul Sharma, rahul@other.com", "acme.in")).toEqual([]);
    });
});

describe("inferFormat", () => {
    it("takes the format most named addresses agree on, with the page that showed it", () => {
        const pages = [
            { url: "https://acme.in/privacy", text: "Grievance Officer Priya Nair priya@acme.in" },
            { url: "https://acme.in/contact", text: "Sales: Anil Kumar anil@acme.in. Press: Ravi Teja ravi.teja@acme.in" },
        ];
        expect(inferFormat(pages, "acme.in")).toEqual({ pattern: "first", evidenceUrl: "https://acme.in/privacy", samples: 2 });
    });

    it("returns null on a tie or with nothing found", () => {
        expect(inferFormat([{ url: "u", text: "Priya Nair priya@acme.in and Anil Kumar anil.kumar@acme.in" }], "acme.in")).toBeNull();
        expect(inferFormat([{ url: "u", text: "hello@acme.in" }], "acme.in")).toBeNull();
    });
});

describe("disallowed", () => {
    it("reads the rules for every crawler only", () => {
        const robots = "User-agent: Googlebot\nDisallow: /g\n\nUser-agent: *\nDisallow: /admin\nDisallow: /private # note\nAllow: /";
        expect(disallowed(robots)).toEqual(["/admin", "/private"]);
    });
});

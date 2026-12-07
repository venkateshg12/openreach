import { describe, expect, it } from "vitest";
import { candidatesFor, isValidSyntax, nameParts } from "./patterns";
import { providerOf } from "./verify";

describe("email patterns", () => {
    it("ranks first@ highest, then first.last@, then flast@", () => {
        const c = candidatesFor("Asha Rao", "https://www.acme.ai/", 3);
        expect(c.map((x) => x.address)).toEqual(["asha@acme.ai", "asha.rao@acme.ai", "arao@acme.ai"]);
        expect(c[0]!.prior).toBeGreaterThan(c[1]!.prior);
    });
    it("drops middle names, initials and honorifics, and strips accents", () => {
        expect(nameParts("Dr. Vidit K. Aatrey")).toEqual({ first: "vidit", last: "aatrey" });
        expect(nameParts("Zoë Agarwal")).toEqual({ first: "zoe", last: "agarwal" });
    });
    it("handles a one-word name", () => {
        expect(candidatesFor("Madhu", "acme.in").map((c) => c.address)).toEqual(["madhu@acme.in"]);
        expect(candidatesFor("Madhu", "acme.in")[0]!.prior).toBe(1);
    });
    it("validates syntax and recognises mail providers", () => {
        expect(isValidSyntax("a.b@acme.ai")).toBe(true);
        expect(isValidSyntax("a..b@acme.ai")).toBe(false);
        expect(providerOf("aspmx.l.google.com.")).toBe("google");
        expect(providerOf("acme-ai.mail.protection.outlook.com")).toBe("microsoft");
    });
});

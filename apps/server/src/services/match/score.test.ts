import { describe, expect, it } from "vitest";
import { cityKey, companyKey, institutionKey, sectorsFor } from "./normalize";
import { SIGNAL_RULES, scorePerson, type PersonFacts, type SignalRule, type UserFacts } from "./score";

const user: UserFacts = {
    education: [{ institution: "Indian Institute of Technology, Madras", startYear: 2022, endYear: 2026 }],
    experience: [{ company: "Razorpay Software Pvt. Ltd." }],
    location: "Hyderabad",
    preferredCities: ["Bangalore"],
    interests: ["developer tools"],
    preferredSectors: [],
    skills: ["TypeScript", "Node.js", "PostgreSQL"],
    targetRoles: ["Backend Engineer"],
    stagePreference: "early",
    embedding: null,
};

const person = (over: Partial<PersonFacts["founder"]> = {}, startup: Partial<PersonFacts["startup"]> = {}): PersonFacts => ({
    founder: { name: "Asha Rao", role: "CTO", location: null, education: [], experience: [], ...over },
    startup: { name: "Acme", sector: "Developer Tools", tags: [], stage: "seed", city: "Bengaluru", techTags: ["typescript", "node", "go"], hiring: true, wantScore: 80, embedding: null, ...startup },
});

describe("normalize", () => {
    it("treats IIT spellings as one institution", () => {
        expect(institutionKey("IIT-M")).toBe("iit madras");
        expect(institutionKey("IIT Madras")).toBe("iit madras");
        expect(institutionKey("Indian Institute of Technology Madras")).toBe("iit madras");
        expect(institutionKey("IITB")).toBe("iit bombay");
        expect(institutionKey("BITS Pilani, Goa Campus")).toBe("bits goa");
        expect(institutionKey("IIT Madras")).not.toBe(institutionKey("IIT Bombay"));
    });
    it("strips company suffixes and maps cities", () => {
        expect(companyKey("Google India Pvt. Ltd.")).toBe("google");
        expect(companyKey("Razorpay Software")).toBe(companyKey("Razorpay"));
        expect(cityKey("Bangalore")).toBe("bengaluru");
        expect(cityKey("Gurugram")).toBe(cityKey("Delhi NCR"));
    });
    it("maps free-text interests onto sectors", () => {
        expect(sectorsFor("devtools")).toContain("Developer Tools");
        expect(sectorsFor("payments")).toContain("Fintech");
    });
});

describe("scorePerson", () => {
    it("ranks a shared school above everything else and labels the connection with it", () => {
        const alum = scorePerson(user, person({ education: [{ institution: "IIT Madras", startYear: 2018, endYear: 2022 }] }));
        const stranger = scorePerson(user, person());
        expect(alum.connection).toBe("IIT Madras");
        expect(alum.signals[0]!.type).toBe("same_institution");
        expect(alum.score).toBeGreaterThan(stranger.score + 30);
    });
    it("gives a bonus when the years overlap", () => {
        const overlap = scorePerson(user, person({ education: [{ institution: "IIT Madras", startYear: 2021, endYear: 2025 }] }));
        const apart = scorePerson(user, person({ education: [{ institution: "IIT Madras", startYear: 2010, endYear: 2014 }] }));
        expect(overlap.score).toBeGreaterThan(apart.score);
    });
    it("finds a shared employer through company-name noise", () => {
        const r = scorePerson(user, person({ experience: [{ company: "Razorpay" }] }));
        expect(r.signals.map((s) => s.type)).toContain("same_employer");
        expect(r.connection).toBe("Razorpay");
    });
    it("every signal carries evidence on both sides", () => {
        const r = scorePerson(user, person({ education: [{ institution: "IIT Madras" }] }));
        for (const s of r.signals) {
            expect(s.evidence.user.length).toBeGreaterThan(0);
            expect(s.evidence.person.length).toBeGreaterThan(0);
        }
    });
    it("matches skills, city, stage, role and sector", () => {
        const types = scorePerson(user, person()).signals.map((s) => s.type);
        expect(types).toEqual(expect.arrayContaining(["skill_overlap", "same_city", "stage_fit", "role_fit", "sector_interest", "hiring"]));
    });
    it("caps the score at 100", () => {
        const r = scorePerson(user, person({ education: [{ institution: "IIT Madras", startYear: 2022, endYear: 2026 }], experience: [{ company: "Razorpay" }] }));
        expect(r.score).toBeLessThanOrEqual(100);
    });
    it("takes new signal rules without changing scorePerson (open/closed)", () => {
        const extra: SignalRule = {
            type: "hiring",
            evaluate: (_u, p) => ({ type: "hiring", label: "extra", weight: 7, evidence: { user: "u", person: p.startup.name } }),
        };
        const base = scorePerson(user, person());
        const extended = scorePerson(user, person(), [...SIGNAL_RULES, extra]);
        expect(extended.signals.some((s) => s.label === "extra")).toBe(true);
        expect(extended.score).toBeCloseTo(Math.min(100, base.score + 7), 1);
    });
});

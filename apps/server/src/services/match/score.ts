import type { MatchSignal } from "@repo/types";
import { cosine } from "../embedding.service";
import { cityKey, companyKey, institutionKey, sectorsFor, techKey } from "./normalize";

/*
  The ranking. Every point of a person's score comes from a named signal with evidence on both sides,
  so the UI can say why someone is ranked where they are and the email can only mention real overlap.
  Weights are hand-set and documented (docs/METHODOLOGY.md), not learned: there is no outcome data yet.
 */

export const WEIGHTS = {
    same_institution: 40,
    same_institution_overlap_bonus: 6,
    same_employer: 34,
    same_city: 8,
    sector_interest: 14,
    skill_overlap_each: 3,
    skill_overlap_max: 12,
    role_fit: 6,
    stage_fit: 5,
    hiring: 5,
    semantic_max: 16,
    want_score_max: 8,
} as const;

// Below this cosine the interests and the startup barely relate; above it scales to semantic_max.
const SEMANTIC_FLOOR = 0.25;
const SEMANTIC_CEIL = 0.6;

interface Edu { institution: string; startYear?: number | null; endYear?: number | null }
interface Job { company: string; title?: string; startYear?: number | null; endYear?: number | null }

export interface UserFacts {
    education: Edu[];
    experience: Job[];
    location: string;
    preferredCities: string[];
    interests: string[];
    preferredSectors: string[];
    skills: string[];
    targetRoles: string[];
    stagePreference: "any" | "early" | "growth";
    embedding: number[] | null;
}

export interface PersonFacts {
    founder: { name: string; role: string; location: string | null; education: Edu[]; experience: Job[] };
    startup: {
        name: string;
        sector: string;
        tags: string[];
        stage: string;
        city: string;
        techTags: string[];
        hiring: boolean;
        wantScore: number;
        embedding: number[] | null;
    };
}

export interface ScoredPerson {
    score: number;
    connection: string;
    signals: MatchSignal[];
}

const EARLY = new Set(["pre-seed", "seed", "series-a"]);
const GROWTH = new Set(["series-b", "series-c", "growth", "public"]);
const ENGINEERING_ROLE = /engineer|developer|sde|swe|backend|frontend|full ?stack|ml|data|devops|sre|research|scientist/i;
const BUSINESS_ROLE = /product|growth|marketing|sales|business|operations|founder'?s office|strategy|analyst/i;

const yearsOverlap = (a: Edu, b: Edu) =>
    a.startYear && a.endYear && b.startYear && b.endYear ? a.startYear <= b.endYear && b.startYear <= a.endYear : false;

/*
  One rule per signal (open/closed): a new signal is a new entry in SIGNAL_RULES, and scorePerson never
  changes. A rule returns its signal with evidence on both sides, or null when it doesn't apply.
 */
export interface SignalRule {
    type: MatchSignal["type"];
    evaluate(user: UserFacts, person: PersonFacts): MatchSignal | null;
}

// 1. Same institution (strongest warm signal: alumni reply to alumni)
const sameInstitution: SignalRule = {
    type: "same_institution",
    evaluate: (user, { founder }) => {
        const hit = user.education
            .flatMap((u) => founder.education.map((f) => ({ u, f })))
            .find(({ u, f }) => institutionKey(u.institution) === institutionKey(f.institution) && institutionKey(u.institution).length > 1);
        if (!hit) return null;
        const overlap = yearsOverlap(hit.u, hit.f);
        return {
            type: "same_institution",
            label: hit.f.institution,
            weight: WEIGHTS.same_institution + (overlap ? WEIGHTS.same_institution_overlap_bonus : 0),
            evidence: { user: `You studied at ${hit.u.institution}`, person: `${founder.name} studied at ${hit.f.institution}${overlap ? " at the same time" : ""}` },
        };
    },
};

// 2. Same past employer
const sameEmployer: SignalRule = {
    type: "same_employer",
    evaluate: (user, { founder }) => {
        const hit = user.experience
            .flatMap((u) => founder.experience.map((f) => ({ u, f })))
            .find(({ u, f }) => companyKey(u.company) === companyKey(f.company) && companyKey(u.company).length > 1);
        if (!hit) return null;
        return {
            type: "same_employer",
            label: hit.f.company,
            weight: WEIGHTS.same_employer,
            evidence: { user: `You worked at ${hit.u.company}`, person: `${founder.name} worked at ${hit.f.company}` },
        };
    },
};

// 3. City: the user's own city or one they want to work in
const sameCity: SignalRule = {
    type: "same_city",
    evaluate: (user, { startup }) => {
        const startupCity = cityKey(startup.city);
        const hit = [user.location, ...user.preferredCities].filter(Boolean).find((c) => cityKey(c) === startupCity);
        if (!hit) return null;
        return {
            type: "same_city",
            label: startup.city,
            weight: WEIGHTS.same_city,
            evidence: { user: cityKey(user.location) === startupCity ? `You are based in ${user.location}` : `You want to work in ${hit}`, person: `${startup.name} is in ${startup.city}` },
        };
    },
};

// 4. Sector the user said they care about
const sectorInterest: SignalRule = {
    type: "sector_interest",
    evaluate: (user, { startup }) => {
        const hit = [...user.preferredSectors, ...user.interests].find(
            (w) => sectorsFor(w).includes(startup.sector) || startup.tags.some((t) => t.toLowerCase() === w.toLowerCase()),
        );
        if (!hit) return null;
        return {
            type: "sector_interest",
            label: startup.sector,
            weight: WEIGHTS.sector_interest,
            evidence: { user: `You are interested in ${hit}`, person: `${startup.name} builds in ${startup.sector}` },
        };
    },
};

// 5. Shared technologies
const skillOverlap: SignalRule = {
    type: "skill_overlap",
    evaluate: (user, { startup }) => {
        const userTech = new Map(user.skills.map((s) => [techKey(s), s]));
        const shared = startup.techTags.filter((t) => userTech.has(techKey(t)));
        if (shared.length === 0) return null;
        return {
            type: "skill_overlap",
            label: shared.slice(0, 3).join(", "),
            weight: Math.min(WEIGHTS.skill_overlap_max, shared.length * WEIGHTS.skill_overlap_each),
            evidence: { user: `You know ${shared.map((t) => userTech.get(techKey(t))).join(", ")}`, person: `${startup.name} uses ${shared.join(", ")}` },
        };
    },
};

// 6. The right founder to write to for the role the user wants
const roleFit: SignalRule = {
    type: "role_fit",
    evaluate: (user, { founder }) => {
        const wantsEngineering = user.targetRoles.some((r) => ENGINEERING_ROLE.test(r));
        const wantsBusiness = user.targetRoles.some((r) => BUSINESS_ROLE.test(r));
        const role = founder.role.toUpperCase();
        if (!((wantsEngineering && /CTO|ENGINEERING|TECH/.test(role)) || (wantsBusiness && /CEO|COO|CPO|PRODUCT/.test(role)))) return null;
        return {
            type: "role_fit",
            label: founder.role,
            weight: WEIGHTS.role_fit,
            evidence: { user: `You want ${user.targetRoles[0]} roles`, person: `${founder.name} is ${founder.role}` },
        };
    },
};

// 7. Stage preference
const stageFit: SignalRule = {
    type: "stage_fit",
    evaluate: (user, { startup }) => {
        const fits = (user.stagePreference === "early" && EARLY.has(startup.stage)) || (user.stagePreference === "growth" && GROWTH.has(startup.stage));
        if (!fits) return null;
        return {
            type: "stage_fit",
            label: startup.stage,
            weight: WEIGHTS.stage_fit,
            evidence: { user: `You prefer ${user.stagePreference}-stage companies`, person: `${startup.name} is at ${startup.stage}` },
        };
    },
};

// 8. Hiring now
const hiring: SignalRule = {
    type: "hiring",
    evaluate: (_user, { startup }) =>
        startup.hiring
            ? { type: "hiring", label: "Hiring", weight: WEIGHTS.hiring, evidence: { user: "You are looking for a role", person: `${startup.name} has open roles` } }
            : null,
};

// 9. Semantic similarity of what the user wants to what the startup does
const semantic: SignalRule = {
    type: "semantic",
    evaluate: (user, { startup }) => {
        if (!user.embedding || !startup.embedding) return null;
        const sim = cosine(user.embedding, startup.embedding);
        const scaled = Math.min(1, (sim - SEMANTIC_FLOOR) / (SEMANTIC_CEIL - SEMANTIC_FLOOR));
        // Under a point it changes no ranking and only clutters the "why you match" list.
        if (scaled * WEIGHTS.semantic_max < 1) return null;
        return {
            type: "semantic",
            label: `${Math.round(sim * 100)}% topic match`,
            weight: Math.round(scaled * WEIGHTS.semantic_max * 10) / 10,
            evidence: { user: "Your interests and target roles", person: `${startup.name}'s description` },
        };
    },
};

export const SIGNAL_RULES: readonly SignalRule[] = [sameInstitution, sameEmployer, sameCity, sectorInterest, skillOverlap, roleFit, stageFit, hiring, semantic];

export const scorePerson = (user: UserFacts, person: PersonFacts, rules: readonly SignalRule[] = SIGNAL_RULES): ScoredPerson => {
    const signals = rules.map((r) => r.evaluate(user, person)).filter((s): s is MatchSignal => s !== null);
    signals.sort((a, b) => b.weight - a.weight);
    const prior = (Math.max(0, Math.min(100, person.startup.wantScore)) / 100) * WEIGHTS.want_score_max;
    const raw = signals.reduce((sum, s) => sum + s.weight, 0) + prior;
    // A personal link (school, employer) is what the Connection column is for; otherwise the top signal.
    const personal = signals.find((s) => s.type === "same_institution" || s.type === "same_employer");
    const connection = (personal ?? signals.find((s) => s.type !== "hiring") ?? signals[0])?.label ?? "";
    return { score: Math.round(Math.min(100, raw) * 10) / 10, connection, signals };
};

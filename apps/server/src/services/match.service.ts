import type { MatchSignal, PeopleQuery } from "@repo/types";
import { NOT_FOUND } from "../constants/http";
import { orm } from "../prisma/db";
import appAssert from "../utils/errors/appAssert";
import { asJson } from "../utils/json";
import { scorePerson, type PersonFacts, type UserFacts } from "./match/score";

/*
  Matching runs over the whole pool on every profile save (a few hundred founders score in
  milliseconds), and the ranked rows are stored so the People table pages without rescoring.
  The pool is small enough to filter in memory; pgvector and SQL filters are the path at 100k+.
 */

const arr = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
const vec = (value: unknown): number[] | null => (Array.isArray(value) && value.length > 0 ? (value as number[]) : null);

export const loadUserFacts = async (userId: string): Promise<UserFacts | null> => {
    const p = await orm.Profile.where({ userId }).first();
    if (!p) return null;
    return {
        education: arr(p.education),
        experience: arr(p.experience),
        location: p.location ?? "",
        preferredCities: arr(p.preferredCities),
        interests: arr(p.interests),
        preferredSectors: arr(p.preferredSectors),
        skills: arr(p.skills),
        targetRoles: arr(p.targetRoles),
        stagePreference: (p.stagePreference as UserFacts["stagePreference"]) ?? "any",
        embedding: vec(p.embedding),
    };
};

const loadPool = async () => {
    const founders = await orm.Founder.include("startup").all();
    return founders.map((f) => ({
        founderId: f.id,
        facts: {
            founder: { name: f.name, role: f.role, location: f.location, education: arr(f.education), experience: arr(f.experience) },
            startup: {
                name: f.startup.name,
                sector: f.startup.sector,
                tags: arr<string>(f.startup.tags),
                stage: f.startup.stage,
                city: f.startup.city,
                techTags: arr<string>(f.startup.techTags),
                hiring: f.startup.hiring,
                wantScore: f.startup.wantScore,
                embedding: vec(f.startup.embedding),
            },
        } satisfies PersonFacts,
    }));
};

/** Scores every founder for this user and replaces their stored ranking. Returns how many were ranked. */
export const computeMatches = async (userId: string): Promise<number> => {
    const user = await loadUserFacts(userId);
    if (!user) return 0;
    const pool = await loadPool();
    const scored = pool
        .map(({ founderId, facts }) => ({ founderId, ...scorePerson(user, facts) }))
        .sort((a, b) => b.score - a.score);
    const computedAt = new Date().toISOString();
    await orm.Match.where({ userId }).deleteAll();
    if (scored.length > 0) {
        await orm.Match.createAll(
            scored.map((s, i) => ({ userId, founderId: s.founderId, score: s.score, rank: i + 1, connection: s.connection, signals: asJson(s.signals), computedAt })),
        );
    }
    return scored.length;
};

// Best address first: a confirmed status beats a higher pattern prior.
const EMAIL_ORDER = ["valid", "public", "catch_all", "unknown", "unchecked", "no_mx", "invalid"];
const byBestEmail = (a: { status: string; confidence: number }, b: { status: string; confidence: number }) =>
    EMAIL_ORDER.indexOf(a.status) - EMAIL_ORDER.indexOf(b.status) || b.confidence - a.confidence;

const emailSummary = (emails: { address: string; status: string; confidence: number; method: string }[]) => {
    const best = [...emails].sort(byBestEmail)[0];
    return best ? { address: best.address, status: best.status, method: best.method } : null;
};

export const listPeople = async (userId: string, query: PeopleQuery) => {
    const rows = await orm.Match.where({ userId })
        .include("founder", (f) => f.include("startup").include("emails"))
        .orderBy((m) => m.rank.asc())
        .all()
        .then((all) => all.flatMap((m) => (m.founder ? [{ ...m, founder: m.founder }] : [])));
    const cards = await orm.PipelineCard.where({ userId }).select("founderId", "stage").all();
    const stageOf = new Map(cards.map((c) => [c.founderId, c.stage]));
    const drafts = await orm.Draft.where({ userId }).select("founderId", "status").all();
    const draftOf = new Map(drafts.map((d) => [d.founderId, d.status]));

    const q = query.q?.toLowerCase();
    const filtered = rows.filter((m) => {
        const s = m.founder.startup;
        if (q && ![m.founder.name, s.name, m.founder.role, s.sector, s.city, m.connection].some((v) => v.toLowerCase().includes(q))) return false;
        if (query.sector && s.sector !== query.sector) return false;
        if (query.stage && s.stage !== query.stage) return false;
        if (query.city && s.city !== query.city) return false;
        if (query.role && !m.founder.role.toUpperCase().includes(query.role.toUpperCase())) return false;
        if (query.connection && !arr<MatchSignal>(m.signals).some((sig) => sig.type === query.connection)) return false;
        return true;
    });
    const start = (query.page - 1) * query.limit;
    const data = filtered.slice(start, start + query.limit).map((m) => ({
        founderId: m.founderId,
        rank: m.rank,
        score: m.score,
        connection: m.connection,
        signals: arr<MatchSignal>(m.signals),
        name: m.founder.name,
        role: m.founder.role,
        location: m.founder.location,
        education: arr(m.founder.education),
        startup: { id: m.founder.startup.id, name: m.founder.startup.name, sector: m.founder.startup.sector, stage: m.founder.startup.stage, city: m.founder.startup.city, website: m.founder.startup.website },
        email: emailSummary(m.founder.emails),
        pipelineStage: stageOf.get(m.founderId) ?? null,
        draftStatus: draftOf.get(m.founderId) ?? null,
    }));
    return {
        data,
        meta: { page: query.page, limit: query.limit, total: filtered.length, hasMore: start + data.length < filtered.length, poolSize: rows.length },
    };
};

/** One person's dossier: the founder, the startup, every email candidate, and why they match. */
export const getPerson = async (userId: string, founderId: string) => {
    const founder = await orm.Founder.where({ id: founderId }).include("startup").include("emails").first();
    appAssert(founder, NOT_FOUND, "Person not found");
    const match = await orm.Match.where({ userId, founderId }).first();
    const cofounders = await orm.Founder.where({ startupId: founder.startupId }).select("id", "name", "role").all();
    const { embedding: _e, ...startup } = founder.startup;
    return {
        id: founder.id,
        name: founder.name,
        role: founder.role,
        location: founder.location,
        bio: founder.bio,
        education: arr(founder.education),
        experience: arr(founder.experience),
        links: arr(founder.links),
        sourceUrls: arr<string>(founder.sourceUrls),
        startup: { ...startup, tags: arr<string>(startup.tags), techTags: arr<string>(startup.techTags), sourceUrls: arr<string>(startup.sourceUrls) },
        cofounders: cofounders.filter((c) => c.id !== founder.id),
        emails: founder.emails
            .map((e) => ({ address: e.address, method: e.method, confidence: e.confidence, status: e.status, detail: e.detail, evidenceUrl: e.evidenceUrl, checkedAt: e.checkedAt }))
            .sort(byBestEmail),
        match: match ? { rank: match.rank, score: match.score, connection: match.connection, signals: arr<MatchSignal>(match.signals) } : null,
    };
};

export const filterOptions = async () => {
    const startups = await orm.Startup.select("sector", "stage", "city").all();
    const uniq = (xs: string[]) => [...new Set(xs)].sort();
    return { sectors: uniq(startups.map((s) => s.sector)), stages: uniq(startups.map((s) => s.stage)), cities: uniq(startups.map((s) => s.city)) };
};

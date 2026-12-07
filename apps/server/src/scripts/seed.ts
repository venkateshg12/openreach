import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { db, orm } from "../prisma/db";
import { embed } from "../services/embedding.service";
import { repoRoot } from "../utils/repoRoot";
import { asJson } from "../utils/json";

/*
  Loads data/startups/*.json (the hand-researched database, format in data/startups/SCHEMA.md) into
  Postgres. Idempotent: upserts by slug, so re-running after editing a file updates in place. A
  startup appearing in two batch files is kept once (first file wins, by domain).
  Usage: pnpm seed
 */

const year = z.number().int().nullable().optional().catch(null);
const edu = z.object({ institution: z.string().min(1), degree: z.string().nullish(), field: z.string().nullish(), startYear: year, endYear: year });
const job = z.object({ company: z.string().min(1), title: z.string().nullish(), startYear: year, endYear: year });
const founderSchema = z.object({
    slug: z.string().min(1),
    name: z.string().min(1),
    role: z.string().min(1).catch("Co-founder"),
    location: z.string().nullish(),
    bio: z.string().nullish(),
    education: z.array(z.unknown()).nullish().transform((xs) => (xs ?? []).flatMap((x) => { const p = edu.safeParse(x); return p.success ? [p.data] : []; })),
    experience: z.array(z.unknown()).nullish().transform((xs) => (xs ?? []).flatMap((x) => { const p = job.safeParse(x); return p.success ? [p.data] : []; })),
    links: z.array(z.object({ kind: z.string(), url: z.string() })).nullish().catch([]),
    sourceUrls: z.array(z.string()).nullish().catch([]),
    publicEmail: z.object({ address: z.string().email(), evidenceUrl: z.string().nullish() }).nullish().catch(null),
});
const startupSchema = z.object({
    slug: z.string().min(1),
    name: z.string().min(1),
    website: z.string().min(1),
    domain: z.string().min(3),
    sector: z.string().min(1),
    tags: z.array(z.string()).nullish().catch([]),
    stage: z.string().min(1).catch("unknown"),
    city: z.string().min(1).catch("India"),
    foundedYear: z.number().int().nullish().catch(null),
    teamSize: z.string().nullish().catch(null),
    fundingNote: z.string().nullish().catch(null),
    description: z.string().min(1),
    techTags: z.array(z.string()).nullish().catch([]),
    hiring: z.boolean().nullish().catch(null),
    careersUrl: z.string().nullish().catch(null),
    ycBatch: z.string().nullish().catch(null),
    whyListed: z.string().nullish().catch(""),
    wantScore: z.number().nullish().catch(50),
    sourceUrls: z.array(z.string()).nullish().catch([]),
    founders: z.array(z.unknown()).default([]),
});

const clean = (s: string | null | undefined) => (s ?? "").trim();
const normDomain = (d: string) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

const main = async () => {
    await db.connect();
    const dir = path.join(repoRoot(), "data", "startups");
    const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
    // domain -> startup id and the founder names already loaded under it
    const seenDomains = new Map<string, { id: string; names: Set<string> }>();
    const seenFounderSlugs = new Set<string>();
    let startups = 0, founders = 0, skipped = 0, emails = 0;
    const toEmbed: { id: string; text: string }[] = [];

    for (const file of files) {
        const raw = JSON.parse(readFileSync(path.join(dir, file), "utf8")) as unknown[];
        for (const item of raw) {
            const parsed = startupSchema.safeParse(item);
            if (!parsed.success) {
                skipped++;
                console.warn(`[seed] ${file}: skipped a startup: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`);
                continue;
            }
            const s = parsed.data;
            const domain = normDomain(s.domain);
            const earlier = seenDomains.get(domain);
            if (earlier) console.warn(`[seed] ${file}: ${s.name} already loaded from an earlier file; merging its founders`);
            const row = {
                name: s.name.trim(), website: s.website.trim(), domain, sector: s.sector.trim(), tags: asJson(s.tags ?? []), stage: s.stage.trim().toLowerCase(),
                city: s.city.trim(), foundedYear: s.foundedYear ?? null, teamSize: s.teamSize ?? null, fundingNote: s.fundingNote ?? null,
                description: s.description.trim(), techTags: asJson(s.techTags ?? []), hiring: s.hiring === true, careersUrl: s.careersUrl ?? null,
                ycBatch: s.ycBatch ?? null, whyListed: clean(s.whyListed), wantScore: Math.round(Math.max(0, Math.min(100, s.wantScore ?? 50))),
                sourceUrls: asJson(s.sourceUrls ?? []),
            };
            const startup = earlier
                ? { id: earlier.id }
                : await orm.Startup.upsert({ create: { slug: s.slug, ...row }, update: row, conflictOn: { slug: s.slug } });
            const loaded = earlier ?? { id: startup.id, names: new Set<string>() };
            if (!earlier) {
                seenDomains.set(domain, loaded);
                startups++;
                toEmbed.push({ id: startup.id, text: `${s.name}: ${s.description} Sector: ${s.sector}. ${(s.tags ?? []).join(", ")}` });
            }

            for (const f of s.founders) {
                const fp = founderSchema.safeParse(f);
                if (!fp.success) { console.warn(`[seed] ${s.name}: skipped a founder: ${fp.error.issues[0]?.message}`); continue; }
                const fd = fp.data;
                const nameKey = fd.name.trim().toLowerCase();
                if (seenFounderSlugs.has(fd.slug) || loaded.names.has(nameKey)) {
                    // Same person from another batch: keep their published email if this copy has one.
                    if (fd.publicEmail) {
                        const existing = await orm.Founder.where({ startupId: loaded.id }).all();
                        const match = existing.find((x) => x.name.trim().toLowerCase() === nameKey);
                        if (match) {
                            const e = { method: "public_page", confidence: 0.95, status: "public", evidenceUrl: fd.publicEmail.evidenceUrl ?? null, detail: "Published by the founder or company" };
                            const address = fd.publicEmail.address.toLowerCase();
                            await orm.FounderEmail.upsert({ create: { founderId: match.id, address, ...e }, update: e, conflictOn: { founderId: match.id, address } });
                            emails++;
                        }
                    }
                    continue;
                }
                seenFounderSlugs.add(fd.slug);
                loaded.names.add(nameKey);
                const frow = {
                    startupId: startup.id, name: fd.name.trim(), role: fd.role.trim(), location: fd.location ?? null, bio: fd.bio ?? null,
                    education: asJson(fd.education), experience: asJson(fd.experience), links: asJson(fd.links ?? []), sourceUrls: asJson(fd.sourceUrls ?? []),
                };
                const founder = await orm.Founder.upsert({ create: { slug: fd.slug, ...frow }, update: frow, conflictOn: { slug: fd.slug } });
                founders++;
                if (fd.publicEmail) {
                    const e = { method: "public_page", confidence: 0.95, status: "public", evidenceUrl: fd.publicEmail.evidenceUrl ?? null, detail: "Published by the founder or company" };
                    await orm.FounderEmail.upsert({ create: { founderId: founder.id, address: fd.publicEmail.address.toLowerCase(), ...e }, update: e, conflictOn: { founderId: founder.id, address: fd.publicEmail.address.toLowerCase() } });
                    emails++;
                }
            }
        }
    }

    console.log(`[seed] embedding ${toEmbed.length} startup descriptions (first run downloads the model)...`);
    const vectors = await embed(toEmbed.map((t) => t.text));
    if (vectors) {
        for (let i = 0; i < toEmbed.length; i++) await orm.Startup.where({ id: toEmbed[i]!.id }).update({ embedding: asJson(vectors[i]) });
    } else console.warn("[seed] embeddings are off; semantic matching will be skipped");

    console.log(`[seed] files=${files.length} startups=${startups} founders=${founders} publicEmails=${emails} skipped=${skipped}`);
    await db.close();
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});

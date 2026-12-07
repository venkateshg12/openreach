import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db, orm } from "../prisma/db";
import { candidatesFor, isValidSyntax } from "../services/email/patterns";
import { findSiteFormat, type SiteFormat } from "../services/email/siteFormat";
import { lookupDomain, probeDomain, type DomainInfo } from "../services/email/verify";
import { repoRoot } from "../utils/repoRoot";

/*
  Finds and checks founder email candidates for the whole database, then writes a results report.
    1. public addresses already in the data (published by the founder) — kept as "public";
    2. the company's own format, learned from a named person's address on its website (services/email/siteFormat.ts);
    3. the top 3 name patterns on the company domain, weighted by published pattern frequencies; the one
       that matches the company's format becomes "site_format" with the page as evidence;
    4. MX lookup per domain (no MX → "no_mx"); provider from the MX host;
    5. SMTP RCPT probe with catch-all detection only when SMTP_PROBE=on (needs outbound port 25).
  No GitHub data is used: GitHub's Acceptable Use Policy forbids using it for unsolicited email.
  Nothing is ever sent. Usage: pnpm emails:find [--limit N]
 */

const SMTP_PROBE = process.env["SMTP_PROBE"] === "on";
const HELO_DOMAIN = process.env["SMTP_HELO_DOMAIN"] ?? "openreach.local";

const main = async () => {
    await db.connect();
    const limitArg = process.argv.indexOf("--limit");
    const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;
    const founders = (await orm.Founder.include("startup").include("emails").all()).slice(0, limit);
    const domains = new Map<string, DomainInfo>();
    const formats = new Map<string, SiteFormat | null>();
    const rows: { startup: string; founder: string; domain: string; mx: string; provider: string; best: string; status: string; method: string; confidence: number }[] = [];

    for (const f of founders) {
        const domain = f.startup.domain;
        if (!domains.has(domain)) domains.set(domain, await lookupDomain(domain));
        const info = domains.get(domain)!;
        const now = new Date().toISOString();
        const strength: Record<string, number> = { public_page: 3, site_format: 2, pattern: 1 };
        const upsert = async (address: string, method: string, confidence: number, status: string, detail: string, evidenceUrl: string | null = null) => {
            // Never let a weaker source overwrite a stronger one (a pattern guess that equals a published address).
            const existing = f.emails.find((e) => e.address === address);
            if (existing && (strength[existing.method] ?? 0) > (strength[method] ?? 0)) {
                await orm.FounderEmail.where({ id: existing.id }).update({ mxHost: info.mxHost, checkedAt: now, ...(info.hasMx ? {} : { status: "no_mx" }) });
                return;
            }
            const data = { method, confidence, status, detail, evidenceUrl, mxHost: info.mxHost, checkedAt: now };
            await orm.FounderEmail.upsert({ create: { founderId: f.id, address, ...data }, update: data, conflictOn: { founderId: f.id, address } });
        };

        // The company's own format, once per domain (only worth fetching when the domain receives mail).
        if (!formats.has(domain)) formats.set(domain, info.hasMx ? await findSiteFormat(f.startup.website, domain) : null);
        const format = formats.get(domain) ?? null;

        // Patterns. With a known company format, its candidate comes first even if outside the top 3.
        const all = candidatesFor(f.name, domain, 7).filter((c) => isValidSyntax(c.address));
        const fromFormat = format ? all.find((c) => c.pattern === format.pattern) : undefined;
        const candidates = [...(fromFormat ? [fromFormat] : []), ...all.filter((c) => c !== fromFormat)].slice(0, 3);
        let probe = new Map<string, string>();
        if (SMTP_PROBE && info.hasMx) probe = await probeDomain(info, candidates.map((c) => c.address), HELO_DOMAIN);
        for (const c of candidates) {
            const status = !info.hasMx ? "no_mx" : probe.get(c.address) ?? "unchecked";
            const provider = info.provider ? ` on ${info.provider === "google" ? "Google Workspace" : info.provider === "microsoft" ? "Microsoft 365" : info.provider}` : "";
            // Seen in use at this company: 0.9. Other guesses on a domain with a known format drop to a third of their prior.
            const prior = c === fromFormat ? 0.9 : fromFormat ? c.prior / 3 : c.prior;
            const confidence = info.hasMx ? (status === "valid" ? 0.97 : status === "invalid" ? 0.02 : prior) : 0;
            if (c === fromFormat) {
                const seen = `${format!.samples} named address${format!.samples > 1 ? "es" : ""}`;
                await upsert(c.address, "site_format", Math.round(confidence * 1000) / 1000, status, `Company format ${c.pattern}, seen in ${seen} on its own site${provider}`, format!.evidenceUrl);
            } else {
                await upsert(c.address, "pattern", Math.round(confidence * 1000) / 1000, status, `Pattern ${c.pattern} (prior ${Math.round(c.prior * 100)}%)${fromFormat ? `; the company uses ${fromFormat.pattern}` : ""}${provider}`);
            }
        }

        const saved = await orm.FounderEmail.where({ founderId: f.id }).all();
        const order = ["public", "valid", "catch_all", "unknown", "unchecked", "no_mx", "invalid"];
        const best = [...saved].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.confidence - a.confidence)[0];
        rows.push({ startup: f.startup.name, founder: f.name, domain, mx: info.hasMx ? "yes" : "no", provider: info.provider ?? "-", best: best?.address ?? "-", status: best?.status ?? "-", method: best?.method ?? "-", confidence: best?.confidence ?? 0 });
    }

    const byProvider: Record<string, number> = {};
    for (const d of domains.values()) byProvider[d.provider ?? "no_mx"] = (byProvider[d.provider ?? "no_mx"] ?? 0) + 1;
    const summary = {
        ranAt: new Date().toISOString(),
        smtpProbe: SMTP_PROBE,
        founders: rows.length,
        domains: domains.size,
        domainsWithMx: [...domains.values()].filter((d) => d.hasMx).length,
        mailProviders: byProvider,
        bestByStatus: rows.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {}),
        bestByMethod: rows.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.method]: (acc[r.method] ?? 0) + 1 }), {}),
        companiesWithSiteFormat: [...formats.values()].filter(Boolean).length,
        siteFormats: [...formats.values()].reduce<Record<string, number>>((acc, x) => (x ? { ...acc, [x.pattern]: (acc[x.pattern] ?? 0) + 1 } : acc), {}),
    };
    const out = path.join(repoRoot(), "docs", "research");
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, "email-run.json"), JSON.stringify({ summary, rows }, null, 2));
    console.log(JSON.stringify(summary, null, 2));
    console.log(`[emails] wrote docs/research/email-run.json`);
    await db.close();
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});

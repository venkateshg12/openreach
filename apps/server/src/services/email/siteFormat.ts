import { nameParts, PATTERNS } from "./patterns";

/*
  The company's real email format, learned from its own website.

  A pattern prior says founders use first@ 66% of the time. One named person's address on the company's
  own site (an Indian privacy policy's Grievance Officer, a contact or careers page) shows what this
  company actually uses. We match that address against the person's name printed next to it, keep only
  the pattern (first, first.last, flast …) and the page it came from, and never store that person's
  address. The founder's address is then built with that pattern.

  Politeness: at most 4 pages per company (home + up to 3 linked privacy/contact/about pages), one company
  at a time, robots.txt respected, a named user agent.
 */

export interface SiteFormat {
    pattern: string; // a PATTERNS name, e.g. "first" or "first.last"
    evidenceUrl: string; // the page where it was seen
    samples: number; // named addresses that agreed on this pattern
}

// Shared inboxes, not people.
const ROLE = /^(info|hello|hi|hey|contact|contactus|support|help|care|customercare|sales|team|careers|jobs|hr|hiring|recruit\w*|talent|admin|privacy|legal|grievance\w*|security|press|media|pr|partners?|partnerships?|billing|accounts?|finance|compliance|dpo|nodal\w*|feedback|no-?reply|founders?|business|biz|ops|operations|marketing|investors?|ir|office|enquir\w*|inquir\w*|query|queries|mail|email|webmaster|abuse|grievances|escalations?|community|developers?|dev|api|events?|growth|social|careers?\w*)$/i;

const ENTITY: Record<string, string> = { "&amp;": "&", "&nbsp;": " ", "&#64;": "@", "&#x40;": "@", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

/** Visible text of a page, with mailto targets kept and common "[at]" obfuscation undone. */
export const pageText = (html: string): string =>
    html
        .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
        .replace(/<a\b[^>]*href=["']mailto:([^"'?]+)[^>]*>/gi, " $1 ")
        .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&[#\w]+;/g, (e) => ENTITY[e.toLowerCase()] ?? " ")
        .replace(/\s*(\[at\]|\(at\)|\{at\}| at )\s*(?=[a-z0-9-]+\s*(\[dot\]|\(dot\)|\.)\s*[a-z])/gi, "@")
        .replace(/\s*(\[dot\]|\(dot\))\s*/gi, ".")
        .replace(/[ \t]+/g, " ");

/** Which pattern turns this full name into this local part, if any. */
export const patternOf = (local: string, fullName: string): string | null => {
    const { first, last } = nameParts(fullName);
    if (!first) return null;
    const l = local.toLowerCase();
    return PATTERNS.find((p) => p.build(first, last) === l)?.pattern ?? null;
};

// "Rahul Sharma", "Mr. Rahul K. Sharma", "Dr Priya Nair": a capitalised name of 1–4 words.
const NAME = /\b(?:(?:Mr|Ms|Mrs|Dr|Shri|Smt)\.?\s+)?([A-Z][a-z]+(?:\s+(?:[A-Z]\.?|[A-Z][a-z]+)){0,3})\b/g;

/**
 * Named addresses on `domain` in this text, each with the pattern its nearby name explains.
 * An address with no name next to it that explains it is ignored: we never guess a format.
 */
export const namedPatterns = (text: string, domain: string): string[] => {
    const host = domain.toLowerCase().replace(/^www\./, "").replace(/\./g, "\\.");
    const re = new RegExp(`\\b([a-z0-9][a-z0-9._%+-]*)@${host}\\b`, "gi");
    const found: string[] = [];
    const seen = new Set<string>();
    for (const m of text.matchAll(re)) {
        const local = m[1]!.toLowerCase();
        if (seen.has(local) || ROLE.test(local)) continue;
        seen.add(local);
        // Names within ~160 characters, nearest first.
        const at = m.index!;
        const window = text.slice(Math.max(0, at - 160), at + m[0].length + 160);
        // A run like "Grievance Officer Rahul Sharma" holds the name somewhere inside: try every 1–3 word span.
        const names = [...window.matchAll(NAME)]
            .flatMap((n) => {
                const words = n[1]!.split(/\s+/);
                const distance = Math.abs(Math.max(0, at - 160) + n.index! - at);
                return words.flatMap((_, i) => [3, 2, 1].map((len) => ({ name: words.slice(i, i + len).join(" "), len, distance }))).filter((x) => x.name.split(" ").length === x.len);
            })
            .sort((a, b) => a.distance - b.distance || b.len - a.len);
        for (const { name } of names) {
            // "Rahul" alone explains only first@; skip single words that could be anything else.
            const pattern = patternOf(local, name);
            if (pattern && (name.includes(" ") || pattern === "first")) {
                found.push(pattern);
                break;
            }
        }
    }
    return found;
};

/** The format most named addresses agree on across the pages, with the first page that showed it. */
export const inferFormat = (pages: { url: string; text: string }[], domain: string): SiteFormat | null => {
    const tally = new Map<string, { samples: number; evidenceUrl: string }>();
    for (const page of pages) {
        for (const pattern of namedPatterns(page.text, domain)) {
            const t = tally.get(pattern) ?? { samples: 0, evidenceUrl: page.url };
            t.samples++;
            tally.set(pattern, t);
        }
    }
    const ranked = [...tally.entries()].sort((a, b) => b[1].samples - a[1].samples);
    const [best, second] = ranked;
    // A tie between two formats tells us nothing.
    if (!best || (second && second[1].samples === best[1].samples)) return null;
    return { pattern: best[0], evidenceUrl: best[1].evidenceUrl, samples: best[1].samples };
};

// ---------------------------------------------------------------- fetching

const UA = "openreach-format-check (company email format; reads at most 4 public pages)";
const LINKS = /privacy|contact|grievance|about|team|careers|terms|legal/i;

const get = async (url: string): Promise<string> => {
    try {
        const r = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(12_000) });
        const type = r.headers.get("content-type") ?? "";
        return r.ok && type.includes("html") ? (await r.text()).slice(0, 2_000_000) : "";
    } catch {
        return "";
    }
};

/** Path prefixes disallowed for every crawler (`User-agent: *`) in robots.txt. */
export const disallowed = (robots: string): string[] => {
    const out: string[] = [];
    let applies = false;
    for (const raw of robots.split(/\r?\n/)) {
        const line = raw.replace(/#.*/, "").trim();
        const [key, ...rest] = line.split(":");
        const value = rest.join(":").trim();
        if (/^user-agent$/i.test(key ?? "")) applies = value === "*";
        else if (applies && /^disallow$/i.test(key ?? "") && value) out.push(value);
    }
    return out;
};

export const findSiteFormat = async (website: string, domain: string): Promise<SiteFormat | null> => {
    let base: URL;
    try {
        base = new URL(website);
    } catch {
        return null;
    }
    const blocked = disallowed(await get(new URL("/robots.txt", base).href));
    const allowed = (u: URL) => u.hostname.replace(/^www\./, "") === base.hostname.replace(/^www\./, "") && !blocked.some((p) => u.pathname.startsWith(p));

    if (!allowed(base)) return null;
    const home = await get(base.href);
    if (!home) return null;
    const pages = [{ url: base.href, text: pageText(home) }];

    const links = [...home.matchAll(/href=["']([^"'#]+)["']/gi)]
        .map((m) => {
            try {
                return new URL(m[1]!, base);
            } catch {
                return null;
            }
        })
        .filter((u): u is URL => !!u && /^https?:$/.test(u.protocol) && LINKS.test(u.pathname) && allowed(u));
    // Privacy and contact pages first: that's where named addresses usually are.
    const rank = (u: URL) => (/privacy|grievance/i.test(u.pathname) ? 0 : /contact/i.test(u.pathname) ? 1 : 2);
    const next = [...new Map(links.map((u) => [u.origin + u.pathname, u])).values()].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
    for (const u of next) {
        const html = await get(u.href);
        if (html) pages.push({ url: u.origin + u.pathname, text: pageText(html) });
    }
    return inferFormat(pages, domain);
};

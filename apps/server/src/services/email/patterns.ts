/*
  Candidate founder addresses from name + domain. Priors are the share of each pattern among
  early-stage founders in VCbacked's 2026 study of 38k founders (first@ 66% overall, 73% at 1–10
  employees, 80% at pre-seed; first.last@ 18%; flast@ 9%). See docs/research/email-finding-research.md.
  No India-specific study exists, so these are a prior, not a measurement for this dataset.
 */

export interface Candidate {
    address: string;
    pattern: string;
    prior: number;
}

export const PATTERNS: { pattern: string; prior: number; build: (f: string, l: string) => string | null }[] = [
    { pattern: "first", prior: 0.66, build: (f) => f },
    { pattern: "first.last", prior: 0.18, build: (f, l) => (l ? `${f}.${l}` : null) },
    { pattern: "flast", prior: 0.087, build: (f, l) => (l ? `${f[0]}${l}` : null) },
    { pattern: "firstlast", prior: 0.03, build: (f, l) => (l ? `${f}${l}` : null) },
    { pattern: "f.last", prior: 0.02, build: (f, l) => (l ? `${f[0]}.${l}` : null) },
    { pattern: "first_last", prior: 0.01, build: (f, l) => (l ? `${f}_${l}` : null) },
    { pattern: "firstl", prior: 0.008, build: (f, l) => (l ? `${f}${l[0]}` : null) },
];

const HONORIFICS = /^(dr|mr|mrs|ms|prof)\.?$/i;

/** Lowercase ASCII first and last name; middle names and initials are dropped. */
export const nameParts = (fullName: string): { first: string; last: string } => {
    const tokens = fullName
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/\(.*?\)/g, " ")
        .split(/\s+/)
        .map((t) => t.toLowerCase().replace(/[^a-z]/g, ""))
        .filter((t, i, all) => t.length > 0 && !(i === 0 && HONORIFICS.test(t)) && !(t.length === 1 && i > 0 && i < all.length - 1));
    const meaningful = tokens.filter((t) => t.length > 1);
    return { first: meaningful[0] ?? tokens[0] ?? "", last: meaningful.length > 1 ? meaningful[meaningful.length - 1]! : "" };
};

export const candidatesFor = (fullName: string, domain: string, limit = 3): Candidate[] => {
    const { first, last } = nameParts(fullName);
    const host = domain.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    if (!first || !host.includes(".")) return [];
    const seen = new Set<string>();
    const out: Candidate[] = [];
    for (const p of PATTERNS) {
        const local = p.build(first, last);
        if (!local) continue;
        const address = `${local}@${host}`;
        if (seen.has(address)) continue;
        seen.add(address);
        out.push({ address, pattern: p.pattern, prior: p.prior });
    }
    // Renormalise over the patterns that apply (a one-word name has only first@).
    const total = out.reduce((s, c) => s + c.prior, 0) || 1;
    return out.map((c) => ({ ...c, prior: Math.round((c.prior / total) * 1000) / 1000 })).slice(0, limit);
};

export const isValidSyntax = (address: string) => /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address) && !address.includes("..");

/*
  The grounding check: a draft may only name people, organisations, places and numbers that appear
  in its fact pack. It extracts candidate claims (capitalised phrases, acronyms, numbers, money) and
  flags any that the pack doesn't contain, plus phrases that imply history that never happened.
  It is a cheap, deterministic guard, not an NLI model: it catches the common small-model failures
  (an invented college, a made-up funding round, "great meeting you last week") and nothing subtler.
 */

// Words that start sentences or are generic in a cold email; never claims on their own.
const COMMON = new Set(
    `hi hello hey dear i i'm i've i'd i'll im my me we our us you your you're it its this that these those the a an and or but if as at in on of for to from with by about
    since while when also so just quick thanks thank best regards cheers warm warmly kind sincerely looking would could can will may might let please
    happy hope hoping really love loved great good keen curious excited impressed noticed saw came read reading following followed been
    monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december
    ps p.s linkedin email call chat coffee minutes minute week weeks month months year years today tomorrow india indian
    ceo cto coo cpo founder co-founder cofounder engineer engineering team product startup startups company role roles
    backend frontend full-stack fullstack stack software developer sde intern internship ai ml
    fellow alum alumni ex test
    what how why who where which there here having given most recently lately currently now then still even only again
    sure absolutely certainly honestly personally specifically particularly especially finally besides however otherwise
    instead rather meanwhile previously earlier later soon being both each every many some one any all not no yes perhaps
    maybe after before during over through between because though although whether either neither another other such
    building working learning studying reading writing exploring having seeing given wanted wanting trying`
        .split(/\s+/)
        .filter(Boolean),
);

const FABRICATED_HISTORY = [
    /\b(as (we|you) (discussed|mentioned|talked))\b/i,
    /\b(great|nice|good) (meeting|talking|speaking|to meet) (you|with you)\b/i,
    /\b(we met|when we met|our (last )?(call|conversation|chat|meeting))\b/i,
    /\byour (recent|latest) (post|tweet|talk|podcast|article|interview)\b/i,
    /\b(congrat\w*) on (your|the) (raise|round|funding)/i,
    /\b(mutual (friend|connection)|referred (me|by))\b/i,
];

const normalise = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9$%.&+'\- ]+/g, " ").replace(/\s+/g, " ").trim();

export interface GroundingReport {
    ok: boolean;
    unsupported: string[];
    fabricatedHistory: string[];
}

/** Candidate claims: capitalised phrases, acronyms, numbers. */
export const claimsIn = (text: string): string[] => {
    const claims = new Set<string>();
    const sentences = text.split(/\n+|(?<=[.!?:])\s+/);
    for (const sentence of sentences) {
        const tokens = sentence.split(/\s+/).filter(Boolean);
        let run: string[] = [];
        // Sentence-initial words are checked too ("Stripe is…"); ordinary sentence starters are in COMMON.
        const flush = () => {
            const words = run.filter((w) => !COMMON.has(w.toLowerCase()));
            if (words.length > 0) claims.add(words.join(" "));
            run = [];
        };
        tokens.forEach((raw) => {
            const word = raw.replace(/^[("'“‘]+|[)"'”’.,!?;:]+$/g, "").replace(/['’]s$/, "");
            const capitalised = /^[A-Z][A-Za-z0-9&.\-+']*$/.test(word) || /^[A-Z0-9]{2,}$/.test(word);
            if (capitalised && word.length > 1) run.push(word);
            else if (run.length) flush();
        });
        if (run.length) flush();
    }
    // Not inside a word: the 0 in "Lab0" or the 3 in "Web3" is part of a name, not a number.
    for (const m of text.matchAll(/(?<![A-Za-z0-9])(?:₹|\$|rs\.?\s?)?\d[\d,.]*\s?(?:%|k|m|mn|million|billion|bn|cr|crore|lakh|x)?\b/gi)) {
        // A sentence's comma or full stop isn't part of the number ("$4M," → "$4M").
        const n = m[0].trim().replace(/[,.]+$/, "");
        // Small bare numbers ("15-minute call", "2 weeks") are not factual claims about anyone.
        if (/^\d{1,2}$/.test(n)) continue;
        claims.add(n);
    }
    return [...claims];
};

// Whole tokens only, with edge punctuation dropped, so "Ola" doesn't hide inside "scholar".
const tokensOf = (s: string) => normalise(s).split(" ").map((t) => t.replace(/^[.\-']+|[.\-']+$/g, "")).filter(Boolean);

export const checkGrounding = (draft: string, allowed: string, extraAllowed: string[] = []): GroundingReport => {
    const corpusTokens = tokensOf([allowed, ...extraAllowed].join(" "));
    const corpusSet = new Set(corpusTokens);
    const corpusPadded = ` ${corpusTokens.join(" ")} `;
    const unsupported = claimsIn(draft).filter((claim) => {
        const c = tokensOf(claim);
        if (c.length === 0) return false;
        if (corpusPadded.includes(` ${c.join(" ")} `)) return false;
        // A multi-word phrase passes when every non-common word in it is in the corpus
        // ("IIT Madras CS" vs "IIT Madras" and "Computer Science" listed separately is still flagged).
        const words = c.filter((w) => !COMMON.has(w));
        return words.length === 0 ? false : !words.every((w) => corpusSet.has(w));
    });
    const fabricatedHistory = FABRICATED_HISTORY.map((re) => re.exec(draft)?.[0]).filter((m): m is string => Boolean(m));
    return { ok: unsupported.length === 0 && fabricatedHistory.length === 0, unsupported, fabricatedHistory };
};

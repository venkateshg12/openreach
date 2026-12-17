import { PROFILE_LIMITS, type ProfileLink } from "@repo/types";
import { urlsIn } from "../draft/cv";

/*
  The sender's profile links (GitHub, LinkedIn, portfolio, ...), read from the CV text in code. A CV
  shows them in two ways: written out ("github.com/asha") or as a word with a hidden hyperlink
  ("LinkedIn"), whose URL pdfToText appends under "Links in this PDF:". Both are read here, so every
  link returned is in the CV text.
 */

// Known platforms by URL. Only profile pages count: a repository or a single post is not a profile.
const PLATFORMS: [label: string, re: RegExp][] = [
    ["LinkedIn", /^linkedin\.com\/in\/[^/]+$/i],
    ["GitHub", /^github\.com\/[^/]+$/i],
    ["Medium", /^(medium\.com\/@[^/]+|[^./]+\.medium\.com)$/i],
    ["X (Twitter)", /^(twitter|x)\.com\/[^/]+$/i],
    ["LeetCode", /^leetcode\.com\/(u\/)?[^/]+$/i],
    ["Kaggle", /^kaggle\.com\/[^/]+$/i],
    ["Hashnode", /^[^./]+\.hashnode\.dev$/i],
    ["Dev.to", /^dev\.to\/[^/]+$/i],
    ["Behance", /^behance\.net\/[^/]+$/i],
    ["Dribbble", /^dribbble\.com\/[^/]+$/i],
    ["Stack Overflow", /^stackoverflow\.com\/users\/\d+(\/[^/]+)?$/i],
    ["YouTube", /^youtube\.com\/(@|c\/|channel\/)[^/]+$/i],
];

// Hosts that are never a personal portfolio, even at their root.
const NOT_PORTFOLIO = /^(github|gitlab|bitbucket|linkedin|medium|twitter|x|leetcode|kaggle|youtube|google|docs\.google|drive\.google|wa|t)\.(com|me|org|co)\b/i;

// Headings that end the header block (name, contacts, links) at the top of a CV.
const HEADING = /^(summary|about|profile|objective|education|academics?|experience|work experience|professional experience|employment|internships?|projects?|personal projects|skills|technical skills|achievements?|awards?|certifications?)\b[:\s]*$/i;

/** "https://www.github.com/Asha/" → "github.com/Asha" */
const bare = (u: string) => u.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[)\].,;|]+$/, "").replace(/\/+$/, "");

export const platformOf = (url: string): string | null => PLATFORMS.find(([, re]) => re.test(bare(url)))?.[0] ?? null;

export const cvProfileLinks = (cvText: string, fullName = ""): ProfileLink[] => {
    const [body = "", tail = ""] = cvText.split("Links in this PDF:");
    const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
    const end = lines.findIndex((l) => HEADING.test(l));
    const headText = (end === -1 ? lines.slice(0, 6) : lines.slice(0, end)).join("\n");
    const headUrls = urlsIn(headText);

    // Written-out URLs first (they are in the reading order of the page), then the hidden hyperlinks.
    const hidden = tail.split("\n").map((l) => l.trim()).filter((l) => /^https?:\/\//i.test(l)).map(bare);
    const all = [...new Set([...urlsIn(body).map(bare), ...hidden])];

    // A portfolio is a site of its own: written in the header, or named after the person.
    const nameParts = fullName.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
    const isPortfolio = (u: string) => {
        if (NOT_PORTFOLIO.test(u) || platformOf(u)) return false;
        const host = u.split("/")[0]!.toLowerCase();
        return headUrls.some((h) => bare(h) === u) || nameParts.some((n) => host.includes(n));
    };

    const out: ProfileLink[] = [];
    const seen = new Set<string>();
    for (const u of all) {
        const label = platformOf(u) ?? (isPortfolio(u) ? "Portfolio" : null);
        if (!label || seen.has(label)) continue;
        seen.add(label);
        out.push({ label, url: `https://${u}` });
    }
    return out.slice(0, PROFILE_LIMITS.links);
};

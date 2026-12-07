/*
  Name normalisation, so "IIT-B", "IIT Bombay" and "Indian Institute of Technology, Bombay" are one
  institution and "Google India Pvt. Ltd." is "google". Matching compares keys; the UI and emails
  always show the names exactly as the user or the source wrote them.
 */

const IIT_CAMPUSES: Record<string, string> = {
    b: "bombay", bombay: "bombay", mumbai: "bombay",
    d: "delhi", delhi: "delhi",
    m: "madras", madras: "madras", chennai: "madras",
    k: "kanpur", kanpur: "kanpur",
    kgp: "kharagpur", kharagpur: "kharagpur",
    r: "roorkee", roorkee: "roorkee",
    g: "guwahati", guwahati: "guwahati",
    h: "hyderabad", hyderabad: "hyderabad",
    bhu: "bhu", varanasi: "bhu",
    ism: "dhanbad", dhanbad: "dhanbad",
    gandhinagar: "gandhinagar", indore: "indore", ropar: "ropar", patna: "patna", jodhpur: "jodhpur",
    mandi: "mandi", bhubaneswar: "bhubaneswar", tirupati: "tirupati", palakkad: "palakkad", goa: "goa",
    jammu: "jammu", dharwad: "dharwad", bhilai: "bhilai",
};

const clean = (s: string) =>
    s
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[.,()'’"]/g, " ")
        .replace(/[-–—/]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

export const institutionKey = (name: string): string => {
    let s = clean(name);
    s = s.replace(/^the /, "");
    // Indian Institute of Technology <campus> / IIT <campus> / IITB
    s = s.replace(/indian institute of technology/g, "iit");
    s = s.replace(/indian institute of information technology/g, "iiit");
    s = s.replace(/indian institute of management/g, "iim");
    s = s.replace(/national institute of technology/g, "nit");
    s = s.replace(/indian institute of science/g, "iisc");
    s = s.replace(/birla institute of technology (and|&) science/g, "bits");
    s = s.replace(/international institute of information technology/g, "iiit");
    const iit = /^iit ?(\w+)/.exec(s);
    if (iit) {
        const campus = IIT_CAMPUSES[iit[1]!] ?? iit[1]!;
        return `iit ${campus}`;
    }
    if (/^iiit ?(h|hyderabad)\b|^iiith\b/.test(s)) return "iiit hyderabad";
    if (/^iiit ?(b|bangalore|bengaluru)\b|^iiitb\b/.test(s)) return "iiit bangalore";
    if (/^iiit ?(d|delhi)\b|^iiitd\b/.test(s)) return "iiit delhi";
    if (/^bits\b/.test(s)) {
        if (/goa/.test(s)) return "bits goa";
        if (/hyderabad/.test(s)) return "bits hyderabad";
        return "bits pilani";
    }
    if (/^iisc\b/.test(s)) return "iisc";
    const nit = /^nit ?(\w+)/.exec(s);
    if (nit) return `nit ${nit[1] === "w" ? "warangal" : nit[1] === "k" ? "karnataka" : nit[1] === "t" ? "trichy" : nit[1] === "tiruchirappalli" ? "trichy" : nit[1]}`;
    if (/^nitk\b/.test(s) || /surathkal/.test(s)) return "nit karnataka";
    if (/^nitw\b/.test(s)) return "nit warangal";
    const iim = /^iim ?(\w+)/.exec(s);
    if (iim) return `iim ${iim[1] === "a" ? "ahmedabad" : iim[1] === "b" ? "bangalore" : iim[1] === "c" ? "calcutta" : iim[1]}`;
    if (/stanford/.test(s)) return "stanford";
    if (/carnegie mellon|^cmu\b/.test(s)) return "carnegie mellon";
    if (/massachusetts institute of technology|^mit\b/.test(s)) return "mit";
    s = s.replace(/\b(university|college|institute|school|of|and|the|campus)\b/g, " ").replace(/\s+/g, " ").trim();
    return s;
};

const COMPANY_NOISE = /\b(private|pvt|limited|ltd|inc|llc|llp|corp|corporation|technologies|technology|tech|labs|software|solutions|services|india|global|co)\b/g;

export const companyKey = (name: string): string => {
    const s = clean(name).replace(/\s*\(.*?\)\s*/g, " ").replace(COMPANY_NOISE, " ").replace(/\s+/g, " ").trim();
    // Known renames and parents
    const aliases: Record<string, string> = { "alphabet": "google", "meta platforms": "meta", "facebook": "meta", "amazon web": "amazon", "aws": "amazon", "flipkart internet": "flipkart", "tata consultancy": "tcs", "goldman sachs": "goldman sachs" };
    return aliases[s] ?? s;
};

export const cityKey = (name: string): string => {
    const s = clean(name).split(" ")[0] ?? "";
    const aliases: Record<string, string> = { bangalore: "bengaluru", bombay: "mumbai", gurgaon: "delhi", gurugram: "delhi", noida: "delhi", new: "delhi", madras: "chennai", calcutta: "kolkata", secunderabad: "hyderabad" };
    if (/delhi|ncr|gurugram|gurgaon|noida/.test(clean(name))) return "delhi";
    return aliases[s] ?? s;
};

/** Sector words a user might type, mapped onto the database's sector names. */
const SECTOR_SYNONYMS: Record<string, string[]> = {
    "AI/ML": ["ai", "ml", "machine learning", "artificial intelligence", "llm", "genai", "generative ai", "deep learning", "nlp", "computer vision", "data science"],
    "Developer Tools": ["developer tools", "devtools", "dev tools", "infrastructure", "infra", "open source", "devops", "cloud", "api"],
    "Fintech": ["fintech", "finance", "payments", "banking", "lending", "insurance", "insurtech", "wealth", "crypto"],
    "B2B SaaS": ["saas", "b2b", "enterprise", "productivity", "hr tech", "sales", "marketing", "security", "cybersecurity", "analytics"],
    "Consumer": ["consumer", "social", "content", "creator", "d2c", "audio", "entertainment"],
    "HealthTech": ["health", "healthtech", "healthcare", "medtech", "fitness", "wellness", "biotech"],
    "EdTech": ["edtech", "education", "learning"],
    "Climate": ["climate", "climatetech", "cleantech", "energy", "sustainability", "ev", "electric vehicles"],
    "Deeptech": ["deeptech", "deep tech", "space", "spacetech", "robotics", "semiconductors", "hardware", "drones", "aerospace"],
    "Commerce": ["ecommerce", "e commerce", "commerce", "retail", "quick commerce"],
    "Logistics": ["logistics", "supply chain", "shipping"],
    "Mobility": ["mobility", "transport", "automotive"],
    "Gaming": ["gaming", "games"],
    "Media": ["media", "news", "publishing"],
};

/** The database sectors a free-text interest refers to. */
export const sectorsFor = (interest: string): string[] => {
    const s = clean(interest);
    return Object.entries(SECTOR_SYNONYMS)
        .filter(([sector, words]) => clean(sector) === s || words.some((w) => s === w || s.includes(w) || (w.length > 3 && w.includes(s))))
        .map(([sector]) => sector);
};

export const techKey = (t: string) => clean(t).replace(/\.js$|js$/, "").replace(/\s+/g, "");

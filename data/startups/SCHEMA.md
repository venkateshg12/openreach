# Startup batch file format (`data/startups/<batch>.json`)

A JSON array. Every fact must come from a public source listed in `sourceUrls` (company website,
Wikipedia, YC company page / yc-oss dataset, press articles, founder's own site or GitHub).
Never use LinkedIn, Crunchbase, Tracxn or any scraped login-walled site as a source. Unknown → null or [].

```json
{
  "slug": "acme-ai",                       // kebab-case, unique
  "name": "Acme AI",
  "website": "https://acme.ai",
  "domain": "acme.ai",                     // the email domain (usually the website host without www)
  "sector": "AI/ML",                       // one of: AI/ML, Developer Tools, Fintech, B2B SaaS, Consumer, HealthTech, EdTech, Climate, Deeptech, Commerce, Logistics, Mobility, Gaming, Media
  "tags": ["llm", "voice"],
  "stage": "seed",                         // pre-seed | seed | series-a | series-b | series-c | growth | public
  "city": "Bengaluru",                     // HQ city in India
  "foundedYear": 2021,
  "teamSize": "11-50",                     // 1-10 | 11-50 | 51-200 | 201-500 | 500+
  "fundingNote": "Seed, $4M led by X (2023)",
  "description": "One or two factual sentences on what they build.",
  "techTags": ["python", "react", "kubernetes"],   // from their careers page / job posts / engineering blog
  "hiring": true,                          // evidence of open roles
  "careersUrl": "https://acme.ai/careers",
  "ycBatch": "W22",                        // null if not YC
  "whyListed": "Engineering-led LLM infra team, hiring backend engineers in Bengaluru.",
  "wantScore": 78,                         // 0-100, rubric below
  "sourceUrls": ["https://acme.ai/about", "https://www.ycombinator.com/companies/acme-ai"],
  "founders": [
    {
      "slug": "jane-doe-acme-ai",
      "name": "Jane Doe",
      "role": "CEO",                       // CEO | CTO | COO | CPO | Co-founder
      "location": "Bengaluru",
      "bio": "One factual sentence.",
      "education": [{ "institution": "IIT Bombay", "degree": "B.Tech", "field": "Computer Science", "startYear": 2010, "endYear": 2014 }],
      "experience": [{ "company": "Google", "title": "Software Engineer", "startYear": 2014, "endYear": 2018 }],
      "links": [{ "kind": "github", "url": "https://github.com/janedoe" }],
      "sourceUrls": ["https://acme.ai/team"],
      "publicEmail": { "address": "jane@acme.ai", "evidenceUrl": "https://acme.ai/contact" }   // ONLY if the founder published it themselves; else null
    }
  ]
}
```

## wantScore rubric ("would I want to work there", for a new-grad full-stack / AI engineer)

| Points | Signal |
|---|---|
| 0-25 | Product is engineering-heavy (AI, infra, devtools, deep tech score high; services/agency low) |
| 0-20 | Stage: seed–Series B best (20), Series C (14), growth/public (8), pre-seed (12) |
| 0-20 | Evidence of hiring engineers now (careers page / recent posts) |
| 0-15 | Founders' technical depth (technical co-founder, open source, strong eng background) |
| 0-10 | Location: Bengaluru / Hyderabad / remote-friendly (10), other metro (6) |
| 0-10 | Traction / funding credibility (reputable investors, revenue, users) |

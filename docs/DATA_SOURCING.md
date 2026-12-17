# Data sourcing

**What's in the database:** 114 Indian startups and 257 founders, researched from public sources with Claude Code and stored in `data/startups/*.json` (four batches: AI/devtools, fintech, B2B SaaS, consumer/deeptech). `pnpm seed` loads them, and `SCHEMA.md` defines the format.

## Sources

| Source | Used for | Terms |
|---|---|---|
| YC company directory via [`yc-oss/api`](https://github.com/yc-oss/api) (232 India-region companies) | Company list, one-liner, batch, team size and website (it has no founder field; founder names come from YC company pages and the sources below) | Public copy of YC's directory; the repository has no licence file |
| Company websites (about, team, careers) | Description, tech stack, hiring, founders | Public pages, read one at a time, robots.txt respected |
| Wikipedia / Wikidata | Founding year, founders, education | CC BY-SA / CC0 |
| Press (YourStory, Inc42, ET, TechCrunch) | Funding, roles, past employers | Read and cited, not copied |
| Founders' own sites, GitHub, talk bios | Education, experience, published emails | Public, self-published |

**Not used:** LinkedIn, Crunchbase, Tracxn, or anything behind a login, and no automated bulk crawling. Every startup and founder row carries `sourceUrls` (288 on startups alone), and the dossier view shows them.

## Selection: "would I want to work there"

Each startup has a `wantScore` (0–100) from the rubric in `data/startups/SCHEMA.md`, scored on:
- engineering-heavy product;
- seed to Series B stage;
- hiring evidence;
- founders' technical depth;
- location;
- traction.

It also gets a one-line `whyListed`. The score is a small prior in ranking (up to 8 points), so my taste never outweighs a user's real connection.

**Exclusions:** big incumbents (over ~1,000 people), companies headquartered abroad, companies that were acquired or shut down, and companies whose founders couldn't be confirmed.

## Coverage

| | |
|---|---|
| Founders with education | 106 / 257 |
| Founders with past employers | 157 / 257 |
| Both | 97 / 257 |
| Startups hiring (with evidence) | 32 / 114 |
| YC-backed | 54 / 114 |

The gaps are deliberate: unknown means null, never a guess. Every conflict between sources (founding year, co-founder lists, HQ city) was recorded in my research notes with the choice made.

## Adding a startup

Add an object to a batch file following `SCHEMA.md`, then run `pnpm --filter server seed`, which upserts by slug. Then run `emails:find` for candidate addresses and `match` to re-rank every saved profile.

## Scaling past the current database

- **Refresh** from the YC dataset nightly (it updates daily).
- **Education and employer histories** from Wikidata SPARQL (CC0, every fact citable).
- **Careers pages** checked weekly for the `hiring` flag.
- **Embeddings** move from JSON to pgvector beyond ~10k rows.

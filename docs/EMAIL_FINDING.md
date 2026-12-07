# Finding and verifying founder emails

Code:
- `apps/server/src/services/email/patterns.ts`: candidates.
- `src/services/email/verify.ts`: MX, provider, SMTP probe.
- `src/services/email/siteFormat.ts`: the company's format, from its own website.
- `src/scripts/find-emails.ts`: the run.

Prices and policies were read on 6 Dec 2026.

## Method

1. **A published address.** If the founder published it (own site, contact page), store it with the evidence URL. Confidence 0.95.
2. **The company's own format, from its own website.** A pattern prior says founders use `first@` 66% of the time; one named person's address on the company's site shows what *this* company uses. Indian privacy policies often have to name a **Grievance Officer** with an email (IT Rules), and contact, about and careers pages often name someone too.
   - We read at most 4 pages per company (home, then privacy, contact and similar pages linked from it), respect `robots.txt` and identify ourselves in the user agent.
   - An address counts only when a name printed next to it explains it (`Rahul Sharma` + `rahul.sharma@` → `first.last`). Shared inboxes (`hello@`, `support@`, `grievance@`) are ignored, and a tie between two formats counts as nothing found.
   - We keep only the **pattern and the page URL**, never the other person's address.
   - The founder's address in that format is stored as `site_format` with confidence 0.9 and the page as evidence; the other pattern guesses for that company drop to a third of their prior.
   - Code: `src/services/email/siteFormat.ts` (tested in `siteFormat.test.ts`).
3. **Patterns,** ranked by published founder frequencies (VCbacked, 38,151 founders and executives):

   | Pattern | Overall | 1–10 people | Pre-seed |
   |---|---|---|---|
   | `first@` | 66.2% | 72.6% | 79.6% |
   | `first.last@` | 17.9% | | |
   | `flast@` | 8.7% | | |

   The top 3 candidates per founder are stored with these priors as confidence.

4. **Verification, in increasing cost:**
   1. **Syntax.**
   2. **MX lookup:** does the domain receive mail, and which provider runs it.
   3. **SMTP `RCPT TO`** (no message sent). Probe a random address first; if it's accepted, the domain is **catch-all** and nothing there can be confirmed. Otherwise each candidate gets `valid` or `invalid`. It only runs with `SMTP_PROBE=on`.

**Not used: GitHub.** An earlier version read founders' commit emails from GitHub's public events. GitHub's Acceptable Use Policy forbids using its data "for the purposes of sending unsolicited emails", and the events feed no longer includes commit emails anyway, so the step was removed.

A weaker source never overwrites a stronger one (published > company format > pattern).

## Results on our 257 founders

From the run on 2026-12-07:

| | |
|---|---|
| Domains | 114 |
| Domains with MX | 111 (Google Workspace 95 · Microsoft 365 12 · Zoho 2 · other 2) |
| No MX | 3 domains, covering 5 founders |
| Company format found on its own site | **17 companies** (16 use `first@`, 1 uses `first.last@`), covering **41 founders** |
| Best address per founder | 2 published · 41 company format · 209 pattern guess · 5 no mail server |
| SMTP probe | **Not run**: outbound port 25 is blocked from the dev laptop (connection to `gmail-smtp-in.l.google.com:25` timed out) and on Render (every plan) |

The UI labels these as **Published**, **Likely** and **No mail server**; a company-format address shows "company format" with a link to the page it was seen on. Nothing is labelled "Verified" without an SMTP answer.

**What verification would add:** Google Workspace rejects unknown mailboxes at RCPT time with `550 5.1.1`. For 83% of our domains, the probe would therefore give a real valid/invalid answer, unless the admin set up a catch-all. Microsoft 365's answers vary by sender IP, so they get lower confidence.

**How to run it for real:** use a VPS that allows port 25. Hostinger documents that it doesn't block it ($6.49/mo); OVH VPS is similar. Set a PTR record, keep concurrency low and use few RCPTs per connection. Then run `SMTP_PROBE=on pnpm emails:find`.

## Cost per 1,000 founders

| Approach | $ per 1,000 | Notes |
|---|---|---|
| Patterns + MX (shipped) | ≈ $0 | Likely, not confirmed |
| + bulk verifier for the top 2–3 patterns | ≈ $2–5 | Reoon $1.19/1k, MillionVerifier $1.78/1k at 50k |
| + own SMTP probe on a port-25 VPS | ≈ $6.50/month flat | Any volume at polite rates |
| Hunter finder | $24.50 (Starter) / $14.90 (Growth) | Charges only for found emails |
| Snov | $39 / $19.80 | |
| Findymail | $19.80 | Verified results only |
| Apollo | ~$25 | Effective cap on "unlimited" plans |
| ZeroBounce finder | ~$390 | 20 credits per find |

**Takeaway:** finding is cheap. **Confirming** is the part that needs either port 25 or a few dollars. At hobby volume, patterns plus a bulk verifier is 5–10× cheaper than buying finds, and it keeps the method explainable.

## Ethics

- The addresses are company work emails, found from public data.
- The tool never sends to them in this build; `SEND_MODE=self_only` is enforced on the server.
- Live use would need an opt-out list and one email plus one follow-up per founder per sender. It would also need DPDP-compliant notice and deletion, with duties applying from about May 2027.

import { promises as dns } from "node:dns";
import net from "node:net";
import crypto from "node:crypto";

/*
  Verification, cheapest first:
  1. syntax;
  2. MX lookup (free, works anywhere): no MX means the domain can't receive mail at all;
  3. mail provider from the MX host (Google Workspace rejects unknown users at RCPT with 550 5.1.1;
     Microsoft 365 is unreliable; Zoho in between);
  4. optional SMTP RCPT TO probe with catch-all detection — needs outbound port 25, which home ISPs,
     this laptop and Render all block, so it is off unless SMTP_PROBE=on on a host that allows it.
  The probe never sends DATA: it asks whether a mailbox exists and quits.
 */

export type MailProvider = "google" | "microsoft" | "zoho" | "other";

export interface DomainInfo {
    domain: string;
    hasMx: boolean;
    mxHost: string | null;
    provider: MailProvider | null;
}

export const providerOf = (mxHost: string): MailProvider => {
    const h = mxHost.toLowerCase();
    if (h.includes("google.com") || h.includes("googlemail.com")) return "google";
    if (h.includes("outlook.com") || h.includes("protection.outlook")) return "microsoft";
    if (h.includes("zoho")) return "zoho";
    return "other";
};

export const lookupDomain = async (domain: string): Promise<DomainInfo> => {
    try {
        const mx = (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority);
        const host = mx[0]?.exchange ?? null;
        return { domain, hasMx: Boolean(host), mxHost: host, provider: host ? providerOf(host) : null };
    } catch {
        return { domain, hasMx: false, mxHost: null, provider: null };
    }
};

export type ProbeResult = "valid" | "invalid" | "catch_all" | "unknown";

const SMTP_TIMEOUT_MS = 8000;

/** One SMTP conversation: EHLO, MAIL FROM, RCPT TO each address, QUIT. Returns each RCPT reply code. */
const rcptCodes = (mxHost: string, addresses: string[], heloDomain: string): Promise<number[]> =>
    new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: mxHost, port: 25 });
        const codes: number[] = [];
        const commands = [`EHLO ${heloDomain}`, `MAIL FROM:<probe@${heloDomain}>`, ...addresses.map((a) => `RCPT TO:<${a}>`), "QUIT"];
        let step = -1; // -1 = waiting for the greeting
        let buffer = "";
        socket.setTimeout(SMTP_TIMEOUT_MS, () => {
            socket.destroy();
            reject(new Error("smtp timeout"));
        });
        socket.on("error", reject);
        socket.on("data", (chunk) => {
            buffer += chunk.toString();
            // A reply is complete when its last line has a space after the code ("250 ok", not "250-...").
            const lines = buffer.split("\r\n").filter(Boolean);
            const last = lines[lines.length - 1];
            if (!last || !/^\d{3} /.test(last)) return;
            buffer = "";
            const code = Number(last.slice(0, 3));
            if (step >= 2 && step < 2 + addresses.length) codes.push(code);
            if (step === -1 && code !== 220) return reject(new Error(`greeting ${code}`));
            step++;
            if (step < commands.length) socket.write(`${commands[step]}\r\n`);
            else {
                socket.end();
                resolve(codes);
            }
        });
    });

/**
 * Probes candidates on one domain together with a random address. If the random one is accepted the
 * domain accepts everything (catch-all) and no individual result means anything.
 */
export const probeDomain = async (info: DomainInfo, addresses: string[], heloDomain: string): Promise<Map<string, ProbeResult>> => {
    const results = new Map<string, ProbeResult>(addresses.map((a) => [a, "unknown"]));
    if (!info.mxHost) return results;
    const random = `zz-${crypto.randomBytes(6).toString("hex")}@${info.domain}`;
    try {
        const codes = await rcptCodes(info.mxHost, [random, ...addresses], heloDomain);
        const [randomCode, ...rest] = codes;
        const catchAll = randomCode !== undefined && randomCode >= 200 && randomCode < 300;
        addresses.forEach((a, i) => {
            const code = rest[i];
            if (code === undefined) return;
            if (catchAll) results.set(a, "catch_all");
            else if (code >= 200 && code < 300) results.set(a, "valid");
            else if (code >= 500 && code < 600) results.set(a, "invalid");
        });
    } catch {
        // Port 25 blocked, greylisted or rate-limited: leave everything "unknown".
    }
    return results;
};

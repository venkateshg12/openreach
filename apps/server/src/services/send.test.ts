import { describe, expect, it } from "vitest";
import { buildMimeMessage } from "../utils/email/gmail-mime";
import { MAX_FOLLOW_UPS, channelsFor, liveSendBlock, paceWaitMs, pickChannel, replyContext, resolveRecipient, testBanner, type LiveSendFacts, type MailChannel } from "./send.service";

describe("send safety", () => {
    it("self_only always sends to the user's own address", () => {
        expect(resolveRecipient("self_only", "me@gmail.com", "founder@startup.in")).toBe("me@gmail.com");
        expect(resolveRecipient("self_only", "me@gmail.com", null)).toBe("me@gmail.com");
        expect(resolveRecipient("anything-else", "me@gmail.com", "founder@startup.in")).toBe("me@gmail.com");
    });
    it("the banner names who it would have gone to", () => {
        expect(testBanner("founder@startup.in")).toContain("founder@startup.in");
    });
});

describe("follow-up threading", () => {
    const parent = { subject: "Engineering internship at Plane", gmailThreadId: "t1", rfcMessageId: "<a@gmail.com>", sentFrom: "me@gmail.com" };

    it("replies in the same thread, with a subject that matches the first email as sent", () => {
        expect(replyContext(parent, "Re: Engineering internship at Plane", "me@gmail.com", true)).toEqual({
            subject: "Re: [TEST] Engineering internship at Plane",
            threadId: "t1",
            inReplyTo: "<a@gmail.com>",
            threaded: true,
        });
        expect(replyContext(parent, "Re: Engineering internship at Plane", "me@gmail.com", false).subject).toBe("Re: Engineering internship at Plane");
    });

    it("a follow-up to a follow-up stays in the thread without stacking Re:", () => {
        const second = replyContext({ ...parent, subject: "Re: Engineering internship at Plane" }, "Re: Engineering internship at Plane", "me@gmail.com", true);
        expect(second.subject).toBe("Re: [TEST] Engineering internship at Plane");
    });

    it("uses the thread id only from the mailbox that owns it", () => {
        const r = replyContext(parent, "Re: Engineering internship at Plane", "app@gmail.com", true);
        expect(r.threaded && r.threadId).toBeUndefined();
        expect(r.threaded && r.inReplyTo).toBe("<a@gmail.com>");
    });

    it("a rewritten subject, or no earlier email, starts a new email", () => {
        expect(replyContext(parent, "Quick question about Plane", "me@gmail.com", true)).toEqual({ subject: "[TEST] Quick question about Plane", threaded: false });
        expect(replyContext(null, "Hello", "me@gmail.com", false)).toEqual({ subject: "Hello", threaded: false });
    });
});

describe("threading headers", () => {
    const base = { from: "me@gmail.com", to: "me@gmail.com", subject: "Re: [TEST] Hi", text: "Body" };

    it("writes Message-ID, In-Reply-To and References", () => {
        const mime = buildMimeMessage({ ...base, messageId: "<b@gmail.com>", inReplyTo: "<a@gmail.com>" });
        expect(mime).toContain("Message-ID: <b@gmail.com>\r\n");
        expect(mime).toContain("In-Reply-To: <a@gmail.com>\r\nReferences: <a@gmail.com>\r\n");
    });

    it("rejects a message id that could inject a header", () => {
        expect(() => buildMimeMessage({ ...base, inReplyTo: "<a@gmail.com>\r\nBcc: x@evil.com" })).toThrow();
        expect(() => buildMimeMessage({ ...base, messageId: "not-an-id" })).toThrow();
    });
});

describe("pickChannel", () => {
    const ctx = { userId: "u1", connectedGmail: null, own: "me@x.com" };
    const channel = (id: "gmail_user" | "gmail_app" | "simulated", from: string | null): MailChannel => ({
        id,
        sender: () => from,
        deliver: async () => ({ messageId: "", threadId: "" }),
    });

    it("takes the first channel that can send, with its from-address", () => {
        const picked = pickChannel(ctx, [channel("gmail_user", null), channel("gmail_app", "app@x.com"), channel("simulated", "me@x.com")]);
        expect(picked?.channel.id).toBe("gmail_app");
        expect(picked?.from).toBe("app@x.com");
    });
    it("returns null when no channel can send", () => {
        expect(pickChannel(ctx, [channel("gmail_user", null)])).toBeNull();
    });
    it("prefers the user's own Gmail when connected", () => {
        expect(pickChannel({ ...ctx, connectedGmail: "me@gmail.com" })?.channel.id).toBe("gmail_user");
    });
});

describe("live send rules", () => {
    const now = Date.parse("2026-12-18T10:00:00Z");
    const ok: LiveSendFacts = {
        kind: "initial",
        connectedGmail: "me@gmail.com",
        address: "founder@startup.in",
        addressStatus: "public",
        confirmAddress: null,
        pipelineStage: null,
        otherInitials: 0,
        sentFollowUps: 0,
        lastSentAt: null,
        at: now,
    };
    const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString();

    it("lets a first email to a published or verified address through", () => {
        expect(liveSendBlock(ok)).toBeNull();
        expect(liveSendBlock({ ...ok, addressStatus: "valid" })).toBeNull();
    });

    it("only sends from the user's own Gmail", () => {
        expect(liveSendBlock({ ...ok, connectedGmail: null })?.message).toMatch(/Connect your own Gmail/);
    });

    it("refuses with no address, an address no longer on file, or the user's own address", () => {
        expect(liveSendBlock({ ...ok, address: null })).not.toBeNull();
        expect(liveSendBlock({ ...ok, addressStatus: null })?.message).toMatch(/no longer on file/);
        expect(liveSendBlock({ ...ok, address: "ME@gmail.com" })).not.toBeNull();
    });

    it("never sends to an unchecked, undeliverable or rejected address, even if confirmed", () => {
        for (const status of ["unchecked", "no_mx", "invalid"]) {
            const block = liveSendBlock({ ...ok, addressStatus: status, confirmAddress: ok.address });
            expect(block).not.toBeNull();
            expect(block?.needsConfirm).toBeUndefined();
        }
    });

    it("sends to a catch-all or unknown address only once the user confirms that exact address", () => {
        for (const status of ["catch_all", "unknown"]) {
            expect(liveSendBlock({ ...ok, addressStatus: status })?.needsConfirm).toBe(true);
            expect(liveSendBlock({ ...ok, addressStatus: status, confirmAddress: "other@startup.in" })?.needsConfirm).toBe(true);
            expect(liveSendBlock({ ...ok, addressStatus: status, confirmAddress: "Founder@Startup.in" })).toBeNull();
        }
    });

    it("never emails a founder marked closed", () => {
        expect(liveSendBlock({ ...ok, pipelineStage: "closed" })?.message).toMatch(/closed/);
        expect(liveSendBlock({ ...ok, kind: "follow_up", pipelineStage: "closed", lastSentAt: daysAgo(5) })?.message).toMatch(/closed/);
    });

    it("sends one first email per founder", () => {
        expect(liveSendBlock({ ...ok, otherInitials: 1 })?.message).toMatch(/already has a first email/);
    });

    it("follow-ups: three days apart, at most two, none after a reply", () => {
        const fu: LiveSendFacts = { ...ok, kind: "follow_up", otherInitials: 1, lastSentAt: daysAgo(4) };
        expect(liveSendBlock(fu)).toBeNull();
        expect(liveSendBlock({ ...fu, lastSentAt: daysAgo(2) })?.message).toMatch(/wait 3 days/);
        expect(liveSendBlock({ ...fu, lastSentAt: daysAgo(2), at: now + 2 * 24 * 60 * 60 * 1000 })).toBeNull();
        expect(liveSendBlock({ ...fu, sentFollowUps: MAX_FOLLOW_UPS })?.message).toMatch(/stops there/);
        for (const stage of ["replied", "meeting_set", "completed"]) expect(liveSendBlock({ ...fu, pipelineStage: stage })?.message).toMatch(/replied/);
        expect(liveSendBlock({ ...fu, pipelineStage: "contacted" })).toBeNull();
    });
});

describe("live pacing and channels", () => {
    const now = Date.parse("2026-12-18T10:00:00Z");
    const gap = 90_000;

    it("waits out the rest of the gap after the last send", () => {
        expect(paceWaitMs(null, false, now, gap)).toBe(0);
        expect(paceWaitMs(new Date(now - 30_000).toISOString(), false, now, gap)).toBe(60_000);
        expect(paceWaitMs(new Date(now - 120_000).toISOString(), false, now, gap)).toBe(0);
    });

    it("waits a full gap while another email is still going out", () => {
        expect(paceWaitMs(null, true, now, gap)).toBe(gap);
    });

    it("live mode uses only the user's own Gmail", () => {
        expect(channelsFor(true).map((c) => c.id)).toEqual(["gmail_user"]);
        expect(channelsFor(false).map((c) => c.id)).toEqual(["gmail_user", "gmail_app", "simulated"]);
        const ctx = { userId: "u", connectedGmail: null, own: "me@x.com" };
        expect(pickChannel(ctx, channelsFor(true))).toBeNull();
    });
});

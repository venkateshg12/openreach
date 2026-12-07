import { describe, expect, it } from "vitest";
import { buildMimeMessage } from "../utils/email/gmail-mime";
import { pickChannel, replyContext, resolveRecipient, testBanner, type MailChannel } from "./send.service";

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

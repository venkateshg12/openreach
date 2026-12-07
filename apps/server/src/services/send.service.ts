import crypto from "node:crypto";
import { sendDraftSchema } from "@repo/types";
import { appErrorCode } from "../constants/appErrorCode";
import { DAILY_SEND_CAP, GMAIL_SENDER_EMAIL, NODE_ENV, SEND_MODE } from "../constants/env";
import { BAD_REQUEST, CONFLICT, NOT_FOUND, TOO_MANY_REQUESTS } from "../constants/http";
import { OutreachProducer } from "../jobs/producers/outreach.producer";
import { orm, pool } from "../prisma/db";
import appAssert from "../utils/errors/appAssert";
import { appSenderConfigured, sendAsApp, sendAsUser } from "./gmail.service";
import { attachmentsForSend } from "./attachment.service";
import { recordContact } from "./pipeline.service";

/*
  Sending. In self_only mode (the default, and the only mode the assignment allows) every email goes
  to the user's own address — their connected Gmail, else their account email — with the founder's
  address shown in a banner, so the whole flow is real except the final recipient.
 */

export type DeliveryChannel = "gmail_user" | "gmail_app" | "simulated";

type OutgoingMail = Parameters<typeof sendAsUser>[1];
export interface SendContext {
    userId: string;
    connectedGmail: string | null; // the user's own connected Gmail address, if any
    own: string; // where self-only sends go: the connected Gmail, else the account email
}

/*
  How an email leaves (open/closed): each channel says whether it can send for this user, and from
  which address. performSend takes the first that can. A new channel (an SMTP relay, a provider API)
  is one more entry in CHANNELS; the recipient guard, cap and threading code don't change.
 */
export interface MailChannel {
    id: DeliveryChannel;
    /** The address it would send from, or null when it can't be used here. */
    sender(ctx: SendContext): string | null;
    deliver(ctx: SendContext, mail: OutgoingMail, threadId?: string): Promise<{ messageId: string; threadId: string }>;
}

export const CHANNELS: readonly MailChannel[] = [
    { id: "gmail_user", sender: (ctx) => ctx.connectedGmail, deliver: (ctx, mail, threadId) => sendAsUser(ctx.userId, mail, threadId) },
    {
        id: "gmail_app",
        sender: () => (appSenderConfigured() ? GMAIL_SENDER_EMAIL : null),
        deliver: (_ctx, mail, threadId) => sendAsApp({ ...mail, fromName: "openReach (test send)" }, threadId),
    },
    {
        // No Gmail anywhere (local development without Google setup): the flow still completes. Never in production.
        id: "simulated",
        sender: (ctx) => (NODE_ENV !== "production" ? ctx.own : null),
        deliver: async (_ctx, mail, threadId) => {
            const thread = mail.inReplyTo || threadId ? `\nIn-Reply-To: ${mail.inReplyTo ?? "-"} (thread ${threadId ?? "new"})` : "";
            const files = mail.attachments?.length
                ? `\nAttachments: ${mail.attachments.map((a) => `${a.filename} (${a.mimeType}, ${Math.round((a.contentBase64.length * 3) / 4 / 1024)} KB)`).join(", ")}`
                : "";
            console.log(`--- SIMULATED SEND ---\nTo: ${mail.to}\nSubject: ${mail.subject}${thread}${files}\n${mail.text}\n----------------------`);
            return { messageId: "", threadId: "" };
        },
    },
];

/** The first channel that can send for this user, with its from-address. Pure, so it's unit-tested. */
export const pickChannel = (ctx: SendContext, channels: readonly MailChannel[] = CHANNELS) => {
    for (const channel of channels) {
        const from = channel.sender(ctx);
        if (from) return { channel, from };
    }
    return null;
};

/** Pure, so the safety rule is unit-tested: in self_only the founder's address is never returned. */
export const resolveRecipient = (mode: string, own: string, intended: string | null): string => {
    if (mode === "live" && intended) return intended;
    return own;
};

export const testBanner = (intended: string | null) =>
    `[openReach test send — in live mode this would go to ${intended ?? "the founder (no verified address yet)"}]`;

/** The subject as it goes out: test sends are marked so they can't be mistaken for real outreach. */
export const wireSubject = (subject: string, selfOnly: boolean) => (selfOnly ? `[TEST] ${subject}` : subject);

const stripRe = (s: string) => s.replace(/^\s*(re:\s*)+/i, "").trim().toLowerCase();

export interface SentParent {
    subject: string;
    gmailThreadId: string | null;
    rfcMessageId: string | null;
    sentFrom: string | null;
}

/*
  How a follow-up joins the earlier email's Gmail thread. Gmail needs three things: the thread id, the
  In-Reply-To/References headers, and a matching subject. The thread id only works in the mailbox that
  owns the thread, so it's used only when sending from the same address. A follow-up whose subject the
  user changed goes out as a new email, as they'd expect.
 */
export const replyContext = (parent: SentParent | null, subject: string, from: string, selfOnly: boolean) => {
    if (!parent || stripRe(subject) !== stripRe(parent.subject)) return { subject: wireSubject(subject, selfOnly), threaded: false as const };
    return {
        subject: `Re: ${wireSubject(parent.subject.replace(/^\s*(re:\s*)+/i, ""), selfOnly)}`,
        threadId: parent.sentFrom === from ? parent.gmailThreadId ?? undefined : undefined,
        inReplyTo: parent.rfcMessageId ?? undefined,
        threaded: true as const,
    };
};

const startOfUtcDay = () => {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
};

export const sentToday = async (userId: string) =>
    (await orm.Draft.where({ userId, status: "sent" }).where((d) => d.sentAt.gte(startOfUtcDay())).aggregate((a) => ({ n: a.count() }))).n;

export type ClaimResult = "claimed" | "cap" | "conflict";

/*
  Moves a draft to "sending" only if the user is under today's cap. The count and the claim run under
  a per-user advisory lock, so parallel clicks and scheduled jobs firing in the same second can't all
  see room under the cap. In-flight ("sending") emails count against it too.
 */
export const claimSendSlot = async (userId: string, draftId: string, fromStatus: string): Promise<ClaimResult> => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`openreach:send:${userId}`]);
        const { rows } = await client.query<{ n: number }>(
            `SELECT count(*)::int AS n FROM "Draft" WHERE "userId" = $1 AND (status = 'sending' OR (status = 'sent' AND "sentAt" >= $2))`,
            [userId, startOfUtcDay()],
        );
        if (rows[0]!.n >= Number(DAILY_SEND_CAP)) {
            await client.query("ROLLBACK");
            return "cap";
        }
        const updated = await client.query(`UPDATE "Draft" SET status = 'sending', "updatedAt" = now() WHERE id = $1 AND "userId" = $2 AND status = $3`, [draftId, userId, fromStatus]);
        await client.query("COMMIT");
        return updated.rowCount ? "claimed" : "conflict";
    } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
    } finally {
        client.release();
    }
};

export const sendDraft = async (userId: string, draftId: string, input: unknown) => {
    const { scheduledAt } = sendDraftSchema.parse(input ?? {});
    const draft = await orm.Draft.where({ id: draftId, userId }).first();
    appAssert(draft, NOT_FOUND, "Draft not found");
    appAssert(draft.status === "draft" || draft.status === "scheduled", CONFLICT, `This email is ${draft.status}`);
    appAssert(draft.subject.trim() && draft.body.trim(), BAD_REQUEST, "Subject and body are required");

    if (scheduledAt && new Date(scheduledAt).getTime() > Date.now() + 30_000) {
        // Conditional on the status we read, so a concurrent send or edit isn't overwritten.
        const scheduled = await orm.Draft.where({ id: draftId, userId, status: draft.status }).update({ status: "scheduled", scheduledAt, error: null, updatedAt: new Date().toISOString() });
        appAssert(scheduled, CONFLICT, "This email changed while scheduling; try again");
        // The cap is checked again when the job fires (claimSendSlot), since the day may have filled up by then.
        await OutreachProducer.send({ draftId }, new Date(scheduledAt).getTime() - Date.now(), scheduledAt);
        return { id: draftId, status: "scheduled", scheduledAt };
    }

    // Claim it first, so a double click or a scheduled job can't send it twice, and the cap holds.
    const claim = await claimSendSlot(userId, draftId, draft.status);
    appAssert(claim !== "cap", TOO_MANY_REQUESTS, `Daily limit of ${DAILY_SEND_CAP} emails reached`, appErrorCode.SendCapReached);
    appAssert(claim === "claimed", CONFLICT, "This email is already being sent");
    return performSend(draftId);
};

export const cancelSchedule = async (userId: string, draftId: string) => {
    const updated = await orm.Draft.where({ id: draftId, userId, status: "scheduled" }).update({ status: "draft", scheduledAt: null, updatedAt: new Date().toISOString() });
    appAssert(updated, CONFLICT, "This email is not scheduled");
    return { id: draftId, status: "draft" };
};

/** Called directly for "send now" and by the worker for a scheduled send. */
export const performSend = async (draftId: string) => {
    const draft = await orm.Draft.where({ id: draftId }).include("founder", (f) => f.select("id", "name")).first();
    appAssert(draft && draft.status === "sending", CONFLICT, "Nothing to send");
    const user = await orm.User.where({ id: draft.userId }).select("id", "email").first();
    appAssert(user, NOT_FOUND, "User not found");
    const gmail = await orm.GmailAccount.where({ userId: user.id }).select("email").first();
    const own = gmail?.email ?? user.email;
    const to = resolveRecipient(SEND_MODE, own, draft.intendedTo);
    const selfOnly = to === own;
    const text = selfOnly ? `${testBanner(draft.intendedTo)}\n\n${draft.body}` : draft.body;
    const ctx: SendContext = { userId: user.id, connectedGmail: gmail?.email ?? null, own };
    const picked = pickChannel(ctx);
    const from = picked?.from ?? own;

    // A follow-up replies in the thread of the last email sent to this founder.
    const parent =
        draft.kind === "follow_up"
            ? await orm.Draft.where({ userId: draft.userId, founderId: draft.founderId, status: "sent" }).orderBy((d) => d.sentAt.desc()).first()
            : null;
    const reply = replyContext(parent ?? null, draft.subject, from, selfOnly);
    const subject = reply.subject;
    // Our own Message-ID, so a later follow-up can point at this email (the send-only scope can't read it back).
    const rfcMessageId = `<${crypto.randomUUID()}@${from.split("@")[1] ?? "openreach.local"}>`;
    const attachments = await attachmentsForSend(draftId);
    const mail = {
        to,
        subject,
        text,
        messageId: rfcMessageId,
        ...(reply.threaded && reply.inReplyTo ? { inReplyTo: reply.inReplyTo } : {}),
        ...(attachments.length ? { attachments } : {}),
    };
    const threadId = reply.threaded ? reply.threadId : undefined;

    let messageId = "";
    let gmailThreadId = "";
    try {
        appAssert(picked, BAD_REQUEST, "Connect your Gmail in Settings to send", appErrorCode.GmailNotConnected);
        ({ messageId, threadId: gmailThreadId } = await picked.channel.deliver(ctx, mail, threadId));
    } catch (error) {
        await orm.Draft.where({ id: draftId }).update({ status: "draft", error: (error as Error).message.slice(0, 500), updatedAt: new Date().toISOString() });
        throw error;
    }
    const channel = picked.channel.id;

    const sentAt = new Date().toISOString();
    await orm.Draft.where({ id: draftId }).update({
        status: "sent",
        sentAt,
        sentTo: channel === "simulated" ? `${to} (simulated)` : to,
        gmailMessageId: messageId || null,
        gmailThreadId: gmailThreadId || null,
        rfcMessageId,
        sentFrom: from,
        error: null,
        updatedAt: sentAt,
    });
    await recordContact(draft.userId, draft.founderId, draft.kind === "follow_up" ? "Follow-up sent" : "First email sent", sentAt);
    return { id: draftId, status: "sent", sentTo: to, channel, sentAt, threaded: reply.threaded };
};

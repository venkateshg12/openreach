import crypto from "node:crypto";
import { sendDraftSchema } from "@repo/types";
import { appErrorCode } from "../constants/appErrorCode";
import { DAILY_SEND_CAP, GMAIL_SENDER_EMAIL, LIVE_SEND_GAP_SECONDS, NODE_ENV, SEND_MODE } from "../constants/env";
import { BAD_REQUEST, CONFLICT, NOT_FOUND, TOO_MANY_REQUESTS } from "../constants/http";
import { OutreachProducer } from "../jobs/producers/outreach.producer";
import { orm, pool } from "../prisma/db";
import appAssert from "../utils/errors/appAssert";
import { appSenderConfigured, sendAsApp, sendAsUser } from "./gmail.service";
import { attachmentsForSend } from "./attachment.service";
import { recordContact } from "./pipeline.service";

/*
  Sending. In self_only mode (the default) every email goes to the user's own address — their
  connected Gmail, else their account email — with the founder's address shown in a banner, so the
  whole flow is real except the final recipient.

  In live mode (SEND_MODE=live with ALLOW_LIVE_SEND) the email goes to the founder, and every send
  passes liveSendBlock first, at scheduling and again at the moment it leaves: only from the user's own
  Gmail, only to a published or verified address (or one the user confirmed), never to a founder marked
  closed, one first email per founder, at most two follow-ups three days apart, none after a reply.
  Real sends are also spaced LIVE_SEND_GAP_SECONDS apart; a send that comes too soon is queued, not lost.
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

export const isLive = () => SEND_MODE === "live";

/** Live mode never uses the app's shared mailbox or a simulated send: only the user's own Gmail. */
export const channelsFor = (live: boolean, channels: readonly MailChannel[] = CHANNELS) => (live ? channels.filter((c) => c.id === "gmail_user") : channels);

// Addresses a real email may go to: published by the founder or company, or confirmed by SMTP.
const SENDABLE = new Set(["valid", "public"]);
// Plausible but unconfirmed: only with the user's explicit confirmation for that exact address.
const NEEDS_CONFIRM = new Set(["catch_all", "unknown"]);
const STATUS_WORDS: Record<string, string> = { unchecked: "not checked yet", no_mx: "on a domain that can't receive mail", invalid: "rejected by the mail server" };
export const MAX_FOLLOW_UPS = 2;
export const FOLLOW_UP_GAP_MS = 3 * 24 * 60 * 60 * 1000;
// Pipeline stages where they've answered: a follow-up would ignore their reply.
const ANSWERED = new Set(["replied", "meeting_set", "completed"]);

export interface LiveSendFacts {
    kind: string; // initial | follow_up
    connectedGmail: string | null;
    address: string | null; // the draft's founder address
    addressStatus: string | null; // its status on file now; null when it's no longer on file
    confirmAddress?: string | null;
    pipelineStage: string | null;
    otherInitials: number; // first emails to this founder already sent or in flight (not this draft)
    sentFollowUps: number;
    lastSentAt: string | null; // the last email sent to this founder
    at: number; // when this one would go
}

export interface SendBlock {
    message: string;
    needsConfirm?: true;
}

/** Why a real email must not go, or null. Pure, so every rule is unit-tested. */
export const liveSendBlock = (f: LiveSendFacts): SendBlock | null => {
    if (!f.connectedGmail) return { message: "Connect your own Gmail in Settings: real emails only go out from your mailbox" };
    if (f.pipelineStage === "closed") return { message: "This founder is marked closed in your pipeline, so openReach won't email them again" };
    if (!f.address) return { message: "There's no email address for this founder yet" };
    if (f.address.toLowerCase() === f.connectedGmail.toLowerCase()) return { message: "The founder's address is your own Gmail address" };
    if (!f.addressStatus) return { message: `${f.address} is no longer on file for this founder. Regenerate the draft to pick up the current address` };
    if (!SENDABLE.has(f.addressStatus)) {
        if (!NEEDS_CONFIRM.has(f.addressStatus)) {
            return { message: `${f.address} is ${STATUS_WORDS[f.addressStatus] ?? f.addressStatus}. openReach only sends to published or verified addresses` };
        }
        if (f.confirmAddress?.toLowerCase() !== f.address.toLowerCase()) {
            return { message: `${f.address} isn't verified (${f.addressStatus.replace("_", "-")}). Confirm you've checked it before sending`, needsConfirm: true };
        }
    }
    if (f.kind !== "follow_up") {
        if (f.otherInitials > 0) return { message: "This founder already has a first email from you. Send a follow-up instead" };
        return null;
    }
    if (f.pipelineStage && ANSWERED.has(f.pipelineStage)) return { message: "This founder has replied. Answer them in Gmail rather than with a follow-up" };
    if (f.sentFollowUps >= MAX_FOLLOW_UPS) return { message: `You've sent ${MAX_FOLLOW_UPS} follow-ups to this founder; openReach stops there` };
    if (f.lastSentAt && f.at - Date.parse(f.lastSentAt) < FOLLOW_UP_GAP_MS) {
        const from = new Date(Date.parse(f.lastSentAt) + FOLLOW_UP_GAP_MS).toISOString();
        return { message: `Follow-ups wait 3 days after the last email. Schedule this one for ${from.slice(0, 16).replace("T", " ")} UTC or later` };
    }
    return null;
};

/** How long a real send must wait so it's at least gapMs after the last one. Pure. */
export const paceWaitMs = (lastSentAt: string | null, inFlight: boolean, now: number, gapMs: number) => {
    if (inFlight) return gapMs;
    if (!lastSentAt) return 0;
    return Math.max(0, Date.parse(lastSentAt) + gapMs - now);
};

/** Reads the facts liveSendBlock needs for one draft from the database. */
const liveFacts = async (
    draft: { id: string; userId: string; founderId: string; kind: string; intendedTo: string | null },
    connectedGmail: string | null,
    at: number,
    confirmAddress?: string | null,
): Promise<LiveSendFacts> => {
    const [email, card, history] = await Promise.all([
        draft.intendedTo ? orm.FounderEmail.where({ founderId: draft.founderId, address: draft.intendedTo }).select("status").first() : null,
        orm.PipelineCard.where({ userId: draft.userId, founderId: draft.founderId }).select("stage").first(),
        orm.Draft.where({ userId: draft.userId, founderId: draft.founderId })
            .where((d) => d.status.in(["sent", "sending"]))
            .select("id", "kind", "status", "sentAt")
            .all(),
    ]);
    const others = history.filter((d) => d.id !== draft.id);
    const sent = others.filter((d) => d.status === "sent" && d.sentAt);
    return {
        kind: draft.kind,
        connectedGmail,
        address: draft.intendedTo,
        addressStatus: email?.status ?? null,
        confirmAddress: confirmAddress ?? null,
        pipelineStage: card?.stage ?? null,
        otherInitials: others.filter((d) => d.kind !== "follow_up").length,
        sentFollowUps: sent.filter((d) => d.kind === "follow_up").length,
        lastSentAt: sent.map((d) => d.sentAt!).sort().at(-1) ?? null,
        at,
    };
};

const assertLiveAllowed = (block: SendBlock | null) =>
    appAssert(!block, block?.needsConfirm ? CONFLICT : BAD_REQUEST, block?.message ?? "", block?.needsConfirm ? appErrorCode.AddressUnconfirmed : appErrorCode.SendBlocked);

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

export type ClaimResult = "claimed" | "cap" | "conflict" | { paceMs: number };

/*
  Moves a draft to "sending" only if the user is under today's cap. The count and the claim run under
  a per-user advisory lock, so parallel clicks and scheduled jobs firing in the same second can't all
  see room under the cap. In-flight ("sending") emails count against it too. With gapMs (live mode),
  it also refuses until gapMs has passed since the user's last send, and says how long to wait.
 */
export const claimSendSlot = async (userId: string, draftId: string, fromStatus: string, gapMs = 0): Promise<ClaimResult> => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`openreach:send:${userId}`]);
        const { rows } = await client.query<{ n: number; inflight: number; last: Date | null }>(
            `SELECT count(*)::int AS n,
                    -- a send stuck in "sending" for 10 minutes (a crashed process) doesn't hold the others back
                    count(*) FILTER (WHERE status = 'sending' AND "updatedAt" > now() - interval '10 minutes')::int AS inflight,
                    (SELECT max("sentAt") FROM "Draft" WHERE "userId" = $1 AND status = 'sent') AS last
               FROM "Draft" WHERE "userId" = $1 AND (status = 'sending' OR (status = 'sent' AND "sentAt" >= $2))`,
            [userId, startOfUtcDay()],
        );
        const row = rows[0]!;
        if (row.n >= Number(DAILY_SEND_CAP)) {
            await client.query("ROLLBACK");
            return "cap";
        }
        const wait = gapMs > 0 ? paceWaitMs(row.last ? new Date(row.last).toISOString() : null, row.inflight > 0, Date.now(), gapMs) : 0;
        if (wait > 0) {
            await client.query("ROLLBACK");
            return { paceMs: wait };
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

export const liveGapMs = () => Math.max(0, Number(LIVE_SEND_GAP_SECONDS) || 0) * 1000;

/*
  Puts a draft on the queue for scheduledAt. Conditional on the status we read, so a concurrent send or
  edit isn't overwritten. The cap, the gap and (in live mode) every recipient rule are checked again
  when the job fires, since things may have changed by then.
 */
export const scheduleSend = async (userId: string, draftId: string, fromStatus: string, scheduledAt: string, confirmAddress?: string) => {
    const scheduled = await orm.Draft.where({ id: draftId, userId, status: fromStatus }).update({ status: "scheduled", scheduledAt, error: null, updatedAt: new Date().toISOString() });
    appAssert(scheduled, CONFLICT, "This email changed while scheduling; try again");
    await OutreachProducer.send({ draftId, ...(confirmAddress ? { confirmAddress } : {}) }, Date.parse(scheduledAt) - Date.now(), scheduledAt);
    return { id: draftId, status: "scheduled" as const, scheduledAt };
};

export const sendDraft = async (userId: string, draftId: string, input: unknown) => {
    const { scheduledAt, confirmAddress } = sendDraftSchema.parse(input ?? {});
    const draft = await orm.Draft.where({ id: draftId, userId }).first();
    appAssert(draft, NOT_FOUND, "Draft not found");
    appAssert(draft.status === "draft" || draft.status === "scheduled", CONFLICT, `This email is ${draft.status}`);
    appAssert(draft.subject.trim() && draft.body.trim(), BAD_REQUEST, "Subject and body are required");
    const later = scheduledAt && Date.parse(scheduledAt) > Date.now() + 30_000 ? scheduledAt : null;

    // Live: refuse now rather than at send time, so the user sees why while they're still here.
    const live = isLive();
    if (live) {
        const gmail = await orm.GmailAccount.where({ userId }).select("email").first();
        assertLiveAllowed(liveSendBlock(await liveFacts(draft, gmail?.email ?? null, later ? Date.parse(later) : Date.now(), confirmAddress)));
    }

    if (later) return scheduleSend(userId, draftId, draft.status, later, confirmAddress);

    // Claim it first, so a double click or a scheduled job can't send it twice, and the cap holds.
    const claim = await claimSendSlot(userId, draftId, draft.status, live ? liveGapMs() : 0);
    appAssert(claim !== "cap", TOO_MANY_REQUESTS, `Daily limit of ${DAILY_SEND_CAP} emails reached`, appErrorCode.SendCapReached);
    if (typeof claim === "object") {
        // Too soon after the last real send: queue it for just after the gap instead of failing.
        const when = new Date(Date.now() + claim.paceMs + 1000).toISOString();
        return { ...(await scheduleSend(userId, draftId, draft.status, when, confirmAddress)), queued: true };
    }
    appAssert(claim === "claimed", CONFLICT, "This email is already being sent");
    return performSend(draftId, { confirmAddress });
};

/** Hands a claimed draft back to the user with the reason it didn't go. */
const releaseDraft = (draftId: string, error: string) =>
    orm.Draft.where({ id: draftId, status: "sending" }).update({ status: "draft", scheduledAt: null, error: error.slice(0, 500), updatedAt: new Date().toISOString() });

export const cancelSchedule = async (userId: string, draftId: string) => {
    const updated = await orm.Draft.where({ id: draftId, userId, status: "scheduled" }).update({ status: "draft", scheduledAt: null, updatedAt: new Date().toISOString() });
    appAssert(updated, CONFLICT, "This email is not scheduled");
    return { id: draftId, status: "draft" };
};

/** Called directly for "send now" and by the worker for a scheduled send. */
export const performSend = async (draftId: string, opts: { confirmAddress?: string | null } = {}) => {
    const draft = await orm.Draft.where({ id: draftId }).include("founder", (f) => f.select("id", "name")).first();
    appAssert(draft && draft.status === "sending", CONFLICT, "Nothing to send");

    // Everything up to delivery can fail without anything having left: the draft then goes back to the
    // user with the reason, never stuck in "sending".
    let prepared;
    try {
        prepared = await prepareSend(draft, opts.confirmAddress ?? null);
    } catch (error) {
        await releaseDraft(draftId, (error as Error).message);
        throw error;
    }
    const { ctx, picked, to, from, mail, rfcMessageId, threadId, threaded } = prepared;

    let messageId = "";
    let gmailThreadId = "";
    try {
        ({ messageId, threadId: gmailThreadId } = await picked.channel.deliver(ctx, mail, threadId));
    } catch (error) {
        await releaseDraft(draftId, (error as Error).message);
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
    return { id: draftId, status: "sent", sentTo: to, channel, sentAt, threaded };
};

/** Works out who, from where and what for a claimed draft, refusing (live) anything liveSendBlock forbids. */
const prepareSend = async (
    draft: { id: string; userId: string; founderId: string; kind: string; subject: string; body: string; intendedTo: string | null },
    confirmAddress: string | null,
) => {
    const user = await orm.User.where({ id: draft.userId }).select("id", "email").first();
    appAssert(user, NOT_FOUND, "User not found");
    const gmail = await orm.GmailAccount.where({ userId: user.id }).select("email").first();
    const own = gmail?.email ?? user.email;
    const live = isLive();
    // The last check, at the moment it leaves: the address, the pipeline or the history may have changed since it was queued.
    if (live) assertLiveAllowed(liveSendBlock(await liveFacts(draft, gmail?.email ?? null, Date.now(), confirmAddress)));
    const to = resolveRecipient(SEND_MODE, own, draft.intendedTo);
    const selfOnly = to === own;
    const text = selfOnly ? `${testBanner(draft.intendedTo)}\n\n${draft.body}` : draft.body;
    const ctx: SendContext = { userId: user.id, connectedGmail: gmail?.email ?? null, own };
    const picked = pickChannel(ctx, channelsFor(live));
    appAssert(picked, BAD_REQUEST, "Connect your Gmail in Settings to send", appErrorCode.GmailNotConnected);
    const from = picked.from;

    // A follow-up replies in the thread of the last email sent to this founder.
    const parent =
        draft.kind === "follow_up"
            ? await orm.Draft.where({ userId: draft.userId, founderId: draft.founderId, status: "sent" }).orderBy((d) => d.sentAt.desc()).first()
            : null;
    const reply = replyContext(parent ?? null, draft.subject, from, selfOnly);
    // Our own Message-ID, so a later follow-up can point at this email (the send-only scope can't read it back).
    const rfcMessageId = `<${crypto.randomUUID()}@${from.split("@")[1] ?? "openreach.local"}>`;
    const attachments = await attachmentsForSend(draft.id);
    const mail = {
        to,
        subject: reply.subject,
        text,
        messageId: rfcMessageId,
        ...(reply.threaded && reply.inReplyTo ? { inReplyTo: reply.inReplyTo } : {}),
        ...(attachments.length ? { attachments } : {}),
    };
    return { ctx, picked, to, from, mail, rfcMessageId, threadId: reply.threaded ? reply.threadId : undefined, threaded: reply.threaded };
};

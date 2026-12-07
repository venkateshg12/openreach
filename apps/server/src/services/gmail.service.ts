import { auth, gmail } from "@googleapis/gmail";
import { appErrorCode } from "../constants/appErrorCode";
import {
    GMAIL_REDIRECT_URI,
    GMAIL_SENDER_EMAIL,
    GMAIL_SENDER_REFRESH_TOKEN,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    TOKEN_ENCRYPTION_KEY,
} from "../constants/env";
import { BAD_GATEWAY, BAD_REQUEST, INTERNAL_SERVER_ERROR } from "../constants/http";
import { orm } from "../prisma/db";
import { decryptSecret, encryptSecret } from "../utils/crypto";
import { buildMimeMessage, toGmailAppError, toRawMessage, type Mail } from "../utils/email/gmail-mime";
import { AppError } from "../utils/errors/appError";
import appAssert from "../utils/errors/appAssert";

/*
  Gmail, two ways:
  - a user's own Gmail, connected once with the gmail.send scope (never read or modify); and
  - the app's sender account (GMAIL_SENDER_*), used for account emails and for test sends of users
    who haven't connected Gmail.
  Both only ever send; which address receives is decided by send.service (self_only).
 */

// Sending only, plus the address so the user can see which account is connected.
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.send", "openid", "email"];

// The key is checked here, not at connect time, so a bad key can't let a user finish Google's consent and then fail.
export const gmailConfigured = () => Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GMAIL_REDIRECT_URI && /^[0-9a-f]{64}$/i.test(TOKEN_ENCRYPTION_KEY));
export const appSenderConfigured = () => Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GMAIL_SENDER_REFRESH_TOKEN && GMAIL_SENDER_EMAIL);

const oauthClient = () => {
    appAssert(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET, INTERNAL_SERVER_ERROR, "Gmail is not configured on the server", appErrorCode.GmailNotConfigured);
    return new auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GMAIL_REDIRECT_URI);
};

export const gmailAuthUrl = (state: string, loginHint?: string) => {
    appAssert(gmailConfigured(), INTERNAL_SERVER_ERROR, "Gmail connect is not configured on the server", appErrorCode.GmailNotConfigured);
    return oauthClient().generateAuthUrl({
        access_type: "offline",
        prompt: "consent", // so Google issues a refresh token even if this account connected before
        scope: GMAIL_SCOPES,
        include_granted_scopes: false,
        state,
        ...(loginHint ? { login_hint: loginHint } : {}),
    });
};

/** Exchanges the callback code, checks the scope, and stores the encrypted refresh token. */
export const connectGmail = async (userId: string, code: string) => {
    const client = oauthClient();
    let tokens;
    try {
        ({ tokens } = await client.getToken(code));
    } catch (error) {
        console.error("[gmail] code exchange failed", { status: (error as { response?: { status?: number } })?.response?.status });
        throw new AppError(BAD_REQUEST, "Invalid or expired Google authorization; try connecting again", appErrorCode.GmailAuthInvalid);
    }
    appAssert(tokens.scope?.split(" ").includes(GMAIL_SCOPES[0]!), BAD_REQUEST, "The Gmail send permission was not granted", appErrorCode.GmailAuthInvalid);
    appAssert(tokens.refresh_token, BAD_GATEWAY, "Google did not return a refresh token; remove openReach at myaccount.google.com/permissions and connect again", appErrorCode.GmailAuthInvalid);
    appAssert(tokens.id_token, BAD_GATEWAY, "Google did not return the account address", appErrorCode.GmailAuthInvalid);

    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: GOOGLE_CLIENT_ID });
    const email = ticket.getPayload()?.email;
    appAssert(email, BAD_GATEWAY, "Google did not return the account address", appErrorCode.GmailAuthInvalid);

    const row = { email, refreshTokenEnc: encryptSecret(tokens.refresh_token), connectedAt: new Date().toISOString() };
    await orm.GmailAccount.upsert({ create: { userId, ...row }, update: row, conflictOn: { userId } });
    return { email };
};

export const disconnectGmail = async (userId: string) => {
    const account = await orm.GmailAccount.where({ userId }).first();
    if (!account) return;
    // Revoke at Google too, so the grant disappears from the user's account permissions. Best effort:
    // the local copy is deleted either way, and a token Google already revoked fails harmlessly.
    try {
        await oauthClient().revokeToken(decryptSecret(account.refreshTokenEnc));
    } catch (error) {
        console.warn("[gmail] revoke failed; deleting the stored token anyway", { message: (error as Error).message });
    }
    await orm.GmailAccount.where({ userId }).deleteAll();
};

export const getGmailAccount = async (userId: string) => orm.GmailAccount.where({ userId }).select("email", "connectedAt").first();

/** `threadId` files the message into an existing thread of the same mailbox (a follow-up). */
const sendWithRefreshToken = async (refreshToken: string, mail: Mail, threadId?: string) => {
    const client = oauthClient();
    client.setCredentials({ refresh_token: refreshToken });
    try {
        const messages = gmail({ version: "v1", auth: client }).users.messages;
        // With attachments the message can be several MB, so it goes to Gmail's upload endpoint as the
        // raw RFC 822 message (a multipart upload). Without, the plain call carries it in `raw`.
        const { data } = mail.attachments?.length
            ? await messages.send({ userId: "me", requestBody: threadId ? { threadId } : {}, media: { mimeType: "message/rfc822", body: buildMimeMessage(mail) } })
            : await messages.send({ userId: "me", requestBody: { raw: toRawMessage(mail), ...(threadId ? { threadId } : {}) } });
        return { messageId: data.id ?? "", threadId: data.threadId ?? "" };
    } catch (error) {
        throw toGmailAppError(error);
    }
};

/** Sends from the user's connected Gmail. `mail.from` must be that account's address. */
export const sendAsUser = async (userId: string, mail: Omit<Mail, "from">, threadId?: string) => {
    const account = await orm.GmailAccount.where({ userId }).first();
    appAssert(account, BAD_REQUEST, "Connect your Gmail in Settings first", appErrorCode.GmailNotConnected);
    return { ...(await sendWithRefreshToken(decryptSecret(account.refreshTokenEnc), { ...mail, from: account.email }, threadId)), from: account.email };
};

/** Sends from the app's sender account. */
export const sendAsApp = async (mail: Omit<Mail, "from">, threadId?: string) => {
    appAssert(appSenderConfigured(), INTERNAL_SERVER_ERROR, "The app sender is not configured (GMAIL_SENDER_*)", appErrorCode.GmailNotConfigured);
    return { ...(await sendWithRefreshToken(GMAIL_SENDER_REFRESH_TOKEN, { ...mail, from: GMAIL_SENDER_EMAIL }, threadId)), from: GMAIL_SENDER_EMAIL };
};

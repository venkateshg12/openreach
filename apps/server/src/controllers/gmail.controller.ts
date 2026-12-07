import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { CLIENT_URL, COOKIE_PATH_PREFIX, DAILY_SEND_CAP, EMBEDDINGS_ENABLED, JWT_SECRET, NODE_ENV, SEND_MODE } from "../constants/env";
import { OK } from "../constants/http";
import { appSenderConfigured, connectGmail, disconnectGmail, getGmailAccount, gmailAuthUrl, gmailConfigured } from "../services/gmail.service";
import { providerStatus } from "../services/llm/providers";
import { ok } from "../utils/api/apiEnvelope";
import { catchError } from "../utils/errors/catchError";

/*
  Connect Gmail. The browser leaves the app for Google and comes back to /gmail/callback on the API,
  so the user is identified by a short-lived signed `state` (user id + nonce), and the nonce is also
  in a cookie only this browser has — a stolen state can't attach someone else's Gmail.
 */

const NONCE_COOKIE = "gmail_connect_nonce";
const nonceCookie: CookieOptions = { httpOnly: true, sameSite: "lax", secure: NODE_ENV === "production", path: `${COOKIE_PATH_PREFIX}/gmail` };
const sha = (s: string) => crypto.createHash("sha256").update(s).digest();

export const gmailConnectHandler = catchError(async (req, res) => {
    const nonce = crypto.randomBytes(24).toString("hex");
    const state = jwt.sign({ sub: req.userId, nonce, purpose: "gmail_connect" }, JWT_SECRET, { expiresIn: "10m" });
    res.cookie(NONCE_COOKIE, nonce, { ...nonceCookie, maxAge: 10 * 60 * 1000 });
    return res.status(OK).json(ok({ url: gmailAuthUrl(state) }));
});

export const gmailCallbackHandler = catchError(async (req, res) => {
    const back = (status: string) => res.redirect(`${CLIENT_URL}/settings?gmail=${status}`);
    const nonce = req.cookies?.[NONCE_COOKIE];
    res.clearCookie(NONCE_COOKIE, nonceCookie);
    const { code, state, error } = req.query;
    if (error || typeof code !== "string" || typeof state !== "string" || typeof nonce !== "string") return back("denied");
    let payload: { sub?: string; nonce?: string; purpose?: string };
    try {
        payload = jwt.verify(state, JWT_SECRET) as typeof payload;
    } catch {
        return back("expired");
    }
    if (payload.purpose !== "gmail_connect" || !payload.sub || !payload.nonce || !crypto.timingSafeEqual(sha(payload.nonce), sha(nonce))) return back("invalid");
    try {
        await connectGmail(payload.sub, code);
        return back("connected");
    } catch (e) {
        console.error("[gmail] connect failed:", (e as Error).message);
        return back("failed");
    }
});

export const gmailDisconnectHandler = catchError(async (req, res) => {
    await disconnectGmail(req.userId);
    return res.status(OK).json(ok({ connected: false }));
});

/** What the settings page shows: which model providers are on, Gmail, and the send safety mode. */
export const systemStatusHandler = catchError(async (req, res) => {
    const account = await getGmailAccount(req.userId);
    return res.status(OK).json(
        ok({
            models: await providerStatus(),
            embeddings: EMBEDDINGS_ENABLED === "true",
            gmail: { configured: gmailConfigured(), connected: Boolean(account), email: account?.email ?? null, connectedAt: account?.connectedAt ?? null, appSender: appSenderConfigured(), simulated: NODE_ENV !== "production" },
            sendMode: SEND_MODE,
            dailySendCap: Number(DAILY_SEND_CAP),
        }),
    );
});

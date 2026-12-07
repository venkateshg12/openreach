import appAssert from "../utils/errors/appAssert";
import { UNAUTHORIZED } from "../constants/http";
import { appErrorCode } from "../constants/appErrorCode";
import { verifyToken } from "../utils/auth/jwt";
import { orm } from "../prisma/db";
import { AccessTokenPayload } from "../types/auth.types";
import { catchError } from "../utils/errors/catchError";
import { sessionCache } from "../utils/auth/sessionCache";

/*
  A valid signature only proves the token was issued, not that its session is still alive. Without
  the session lookup, logout, password reset, password change and "sign out this device" left the
  access token working for up to its full 15 minutes. The signature is checked first, so forged or
  malformed tokens never reach the database.
 */
/*
  Every authenticated request checks that its session still exists, so a logout or revoked device is
  refused even while its access token is unexpired. A confirmed-active session is remembered for up
  to 60 s (utils/auth/sessionCache.ts); revokeSessions() clears it, so logout still applies at once.
 */
const assertSessionActive = async (sessionId: AccessTokenPayload["sessionId"]) => {
    if (sessionCache.isActive(sessionId)) return;
    const session = await orm.Session.
    where({id : sessionId}).
    where((s) => s.expiresAt.gt(new Date().toISOString())).
    select("id", "expiresAt").
    first();
    appAssert(session, UNAUTHORIZED, "Session expired", appErrorCode.InvalidAccessToken);
    sessionCache.remember(session.id, session.expiresAt);
};

const authenticate = catchError(async (req, _res, next) => {
    const accessToken = req.cookies.accessToken as string | undefined;
    appAssert(accessToken, UNAUTHORIZED, "Not Authorized", appErrorCode.InvalidAccessToken);

    const { error, payload } = verifyToken(accessToken);

    appAssert(
        payload,
        UNAUTHORIZED,
        error == "jwt expired" ? "Token expired" : "Invalid token",
        error == "jwt expired" ? appErrorCode.TokenExpired : appErrorCode.InvalidAccessToken
    );

    await assertSessionActive(payload.sessionId);

    req.userId = payload.userId;
    req.sessionId = payload.sessionId;
    req.role = payload.role;
    next();
});

export default authenticate;

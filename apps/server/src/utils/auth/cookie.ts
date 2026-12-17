import type { CookieParams } from "@repo/types";
import type { CookieOptions, Response } from "express";
import { COOKIE_PATH_PREFIX, NODE_ENV } from "../../constants/env";
import { thirtyDaysFromNow } from "../date/date";

const secure = NODE_ENV !== "development";
export const REFRESH_PATH = "/auth/refresh";
// Where the browser sends the refresh request, which differs from REFRESH_PATH behind a prefixing proxy.
const REFRESH_COOKIE_PATH = `${COOKIE_PATH_PREFIX}${REFRESH_PATH}`;

const defaults: CookieOptions = {
    sameSite: "strict",
    httpOnly: true,
    secure
};

/*
  The cookie outlives the token inside it on purpose. The token still expires after 15 minutes
  (utils/auth/jwt.ts), but logout needs it to find the session to delete: if the browser dropped the
  cookie with the token, logging out after an idle spell left the session and its refresh token alive.
 */
export const getAccessTokenCookieOptions = (): CookieOptions => ({
    ...defaults,
    expires: thirtyDaysFromNow()
});

export const getRefreshTokenCookieOptions = (): CookieOptions => ({
    ...defaults,
    expires: thirtyDaysFromNow(),
    path: REFRESH_COOKIE_PATH
});

export const setAuthCookies = ({ res, accessToken, refreshToken }: CookieParams) =>
    res.cookie("accessToken", accessToken, getAccessTokenCookieOptions()).cookie("refreshToken", refreshToken, getRefreshTokenCookieOptions());

export const clearAuthCookies = (res: Response) =>
    res.clearCookie("accessToken").clearCookie("refreshToken", { ...defaults, path: REFRESH_COOKIE_PATH });

import type { Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logoutHandler } from "../../controllers/auth.controller";
import { revokeSessions } from "../../services/auth.service";
import { getAccessTokenCookieOptions, getRefreshTokenCookieOptions } from "./cookie";
import { signToken, verifyToken } from "./jwt";

vi.mock("../../services/auth.service", () => ({ revokeSessions: vi.fn() }));

const NOW = new Date("2026-01-01T00:00:00Z");
const MINUTE = 60_000;

const fakeResponse = () => {
    const res = { clearCookie: vi.fn(), status: vi.fn(), json: vi.fn() };
    res.clearCookie.mockReturnValue(res);
    res.status.mockReturnValue(res);
    return res;
};

describe("logout after the access token has expired", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        vi.mocked(revokeSessions).mockClear();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("keeps the access cookie as long as the refresh cookie, so logout still receives it", () => {
        expect(getAccessTokenCookieOptions().expires).toEqual(getRefreshTokenCookieOptions().expires);
    });

    it("still revokes the session, though the token itself no longer signs anyone in", async () => {
        const accessToken = signToken({ userId: "user-1", sessionId: "session-1", role: "user" } as never);
        vi.setSystemTime(new Date(NOW.getTime() + 16 * MINUTE));
        expect(verifyToken(accessToken).error).toBe("jwt expired");

        const res = fakeResponse();
        await logoutHandler({ cookies: { accessToken } } as unknown as Request, res as unknown as Response, vi.fn());

        expect(revokeSessions).toHaveBeenCalledWith({ id: "session-1" });
        expect(res.status).toHaveBeenCalledWith(200);
    });
});

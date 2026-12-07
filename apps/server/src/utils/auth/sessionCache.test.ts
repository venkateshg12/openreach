import { beforeEach, describe, expect, it } from "vitest";
import { sessionCache } from "./sessionCache";

describe("sessionCache", () => {
    const far = new Date(Date.now() + 86_400_000).toISOString();
    beforeEach(() => sessionCache.clear());

    it("is a miss until a session is confirmed active", () => {
        expect(sessionCache.isActive("s1")).toBe(false);
        sessionCache.remember("s1", far);
        expect(sessionCache.isActive("s1")).toBe(true);
    });
    it("expires after 60 seconds, so the database is asked again", () => {
        const now = Date.now();
        sessionCache.remember("s1", far, now);
        expect(sessionCache.isActive("s1", now + 59_000)).toBe(true);
        expect(sessionCache.isActive("s1", now + 61_000)).toBe(false);
    });
    it("never outlives the session itself", () => {
        const now = Date.now();
        sessionCache.remember("s1", new Date(now + 5_000).toISOString(), now);
        expect(sessionCache.isActive("s1", now + 6_000)).toBe(false);
    });
    it("forgets revoked sessions at once (logout)", () => {
        sessionCache.remember("s1", far);
        sessionCache.remember("s2", far);
        sessionCache.forget(["s1"]);
        expect(sessionCache.isActive("s1")).toBe(false);
        expect(sessionCache.isActive("s2")).toBe(true);
    });
});

/*
  Remembers, for a short while, that a session was active, so an authenticated request doesn't pay a
  database round trip just to re-check it (about 280 ms from India to the US database).
  - Only "active" is cached, never "missing", so a new login is seen at once.
  - revokeSessions() calls forget(), so logout and "sign out other devices" take effect immediately
    on this instance. Another API instance may accept a revoked session for at most TTL_MS.
  - A session's own expiry is respected: an entry never outlives the session.
 */

const TTL_MS = 60_000;
const MAX_ENTRIES = 10_000;

// sessionId -> time (ms) until which the session may be treated as active without asking the database
const activeUntil = new Map<string, number>();

export const sessionCache = {
    isActive(sessionId: string, now = Date.now()): boolean {
        const until = activeUntil.get(sessionId);
        if (until === undefined) return false;
        if (until > now) return true;
        activeUntil.delete(sessionId);
        return false;
    },

    remember(sessionId: string, expiresAt: string, now = Date.now()): void {
        if (activeUntil.size >= MAX_ENTRIES) {
            // Drop the oldest entry (Map keeps insertion order); a miss only costs one query.
            const oldest = activeUntil.keys().next().value;
            if (oldest !== undefined) activeUntil.delete(oldest);
        }
        activeUntil.set(sessionId, Math.min(now + TTL_MS, Date.parse(expiresAt)));
    },

    forget(sessionIds: readonly string[]): void {
        for (const id of sessionIds) activeUntil.delete(id);
    },

    clear(): void {
        activeUntil.clear();
    },
};

import { QueryClient } from "@tanstack/react-query";
import { isServerUnavailable } from "@/lib/serverStatus";
import { useServerStore } from "@/store/server.store";

// About two minutes of patience in total — enough for a slow free-tier cold start with margin.
const MAX_WAKE_RETRIES = 24;

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            // Only "the server isn't up yet" is worth retrying; a 4xx or a business error would just
            // fail again. While a query retries it stays pending, so the page keeps its skeletons
            // instead of flipping to an error or empty state.
            retry: (failureCount, error) =>
                failureCount < MAX_WAKE_RETRIES &&
                isServerUnavailable((error as { status?: unknown } | null)?.status),
            retryDelay: (attempt) => Math.min(2000 * (attempt + 1), 5000),
            // Data fetched in the last 30 s is shown without asking the server again, so moving between
            // pages is instant. Saves, sends and drafts invalidate their queries, so they still refresh at once.
            staleTime: 30_000,
        }
    }
})

// Safety net: a query that ran out of retries before the server finished waking is refetched the
// moment the server answers, rather than staying failed until the visitor reloads.
useServerStore.subscribe((state, previous) => {
    if (previous.status === "waking" && state.status === "ready") {
        queryClient.refetchQueries({
            type: "active",
            predicate: (query) => query.state.status === "error",
        });
    }
});

export default queryClient;

/**
 * Query keys holding data that belongs to the signed-in user. On logout the queries themselves
 * go quiet — they are gated on `user` — but their cached data stays, so dropping the entries is what
 * actually empties them.
 *
 * `profile` is deliberately absent: AuthLoader keeps an observer on it for the whole session, so
 * removing it would send the query straight back out. Logout overwrites it with null instead.
 */
const USER_SCOPED_KEYS = [
    "sessions",
];

// Called wherever the session ends — logout, a failed refresh, a session that no longer resolves.
export const clearUserQueries = () => {
    for (const key of USER_SCOPED_KEYS) {
        queryClient.removeQueries({ queryKey: [key] });
    }
};

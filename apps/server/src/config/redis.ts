import { RedisOptions } from "ioredis";
import { CACHE_REDIS_HOST, CACHE_REDIS_PASSWORD, CACHE_REDIS_PORT, CACHE_REDIS_TLS, CACHE_REDIS_USERNAME, REDIS_HOST, REDIS_PASSWORD, REDIS_PORT, REDIS_TLS, REDIS_USERNAME } from "../constants/env";

const queueTls = REDIS_TLS === "true" ? { tls: {} } : {};
const cacheTls = CACHE_REDIS_TLS === "true" ? { tls: {} } : {};


export const getRedisConfig = (): RedisOptions => ({
    host: REDIS_HOST,
    port: Number(REDIS_PORT),
    username: REDIS_USERNAME || undefined,
    password: REDIS_PASSWORD || undefined,
    ...queueTls,
    maxRetriesPerRequest: null,
    enableReadyCheck: false
});

export const getRateLimiterRedisConfig = (): RedisOptions => ({
    host: REDIS_HOST,
    port: Number(REDIS_PORT),
    username: REDIS_USERNAME || undefined,
    password: REDIS_PASSWORD || undefined,
    ...queueTls,
    maxRetriesPerRequest: 1, // Fail fast so circuit breaker trips to memory store
    connectTimeout: 2000, // max time to wait for a Redis connection
    commandTimeout: 1000, // max time to wait for a Redis command response (1 second)
    enableReadyCheck: true // Only a real reply counts as connected; the breaker closes on "ready"
});

/*
  The cache sits on the request path of every cached read, and a miss only costs a Mongo query, so it
  gives up much sooner than the rate limiter: 200ms per command, and no offline queue — while
  disconnected, commands fail at once instead of piling up until Redis returns.
 */
export const getCacheRedisConfig = (): RedisOptions => ({
    host: CACHE_REDIS_HOST,
    port: Number(CACHE_REDIS_PORT),
    username: CACHE_REDIS_USERNAME || undefined,
    password: CACHE_REDIS_PASSWORD || undefined,
    ...cacheTls,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    commandTimeout: 300,
    enableOfflineQueue: false,
    enableReadyCheck: true // Only a real reply counts as connected; see the half-open note in cache.ts
});



/* 
"maxRetriesPerRequest tells ioredis how many times to retry an individual Redis command before giving up. 
If it's set to 5, ioredis retries that command up to 5 times and then throws an error if Redis is still unavailable. 
If it's set to null, ioredis doesn't give up after a fixed number of retries. It keeps the connection alive (reconnecting as needed), 
which allows BullMQ's long-running workers to continue once Redis becomes available again."
 */


/* 
"enableReadyCheck controls whether ioredis performs an additional readiness check after connecting to Redis. 
When it's true, ioredis waits until Redis reports that it's fully ready before sending commands. 
When it's false, it skips that extra check and starts using the connection immediately. 
BullMQ commonly uses false because its long-running workers and reconnection logic don't require the extra readiness handshake."
 */
import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import {
    CORS_ORIGIN,
    ENABLE_QUEUE_DASHBOARD,
    NODE_ENV,
    PORT,
    RUN_WORKER_IN_API,
    QUEUE_DASHBOARD_PASSWORD,
    QUEUE_DASHBOARD_USER,
} from "./constants/env";
import { ok } from "./utils/api/apiEnvelope";
import { redactTokens } from "./utils/auth/verificationToken";
import { notFound } from "./middleware/notFound";
import { errorHandler } from "./middleware/errorHandler";
import { db, pool } from "./config/db";
import { visitorIdMiddleware } from "./middleware/visitorId";
import { globalLimiter } from "./config/ratelimiter";
import crypto from "node:crypto";
import { ExpressAdapter } from "@bull-board/express";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { emailQueue } from "./jobs/queues/email.queue";
import { outreachQueue } from "./jobs/queues/outreach.queue";
import { cache } from "./utils/cache";
import { redisConnection } from "./jobs/redis/connection";
import { authRoutes } from "./routes/auth.route";
import sessionRoutes from "./routes/session.route";
import { outreachRoutes } from "./routes/outreach.route";



/**
 * Basic auth for the queue dashboard. Compared with a timing-safe digest comparison so the
 * credentials can't be recovered a character at a time.
 */
const queueDashboardAuth: express.RequestHandler = (req, res, next) => {
    const header = req.headers.authorization ?? "";
    const [scheme, encoded] = header.split(" ");

    if (scheme === "Basic" && encoded) {
        const [user, password] = Buffer.from(encoded, "base64").toString().split(":");
        if (matchesSecret(user, QUEUE_DASHBOARD_USER) && matchesSecret(password, QUEUE_DASHBOARD_PASSWORD)) {
            return next();
        }
    }

    res.setHeader("WWW-Authenticate", 'Basic realm="Queues"');
    res.status(401).send("Authentication required");
};

// Hashing first keeps the comparison length-independent, since timingSafeEqual throws on a
// length mismatch — which would itself leak the length.
const matchesSecret = (candidate: string | undefined, expected: string): boolean => {
    const a = crypto.createHash("sha256").update(candidate ?? "").digest();
    const b = crypto.createHash("sha256").update(expected).digest();
    return crypto.timingSafeEqual(a, b);
};

const HEALTH_REDIS_TIMEOUT_MS = 1000;
// Long enough for a draft being generated on a local CPU model to finish.
const SHUTDOWN_TIMEOUT_MS = 120_000;

async function main() {
    // Fail at boot, not on the first request, if the database is unreachable.
    await db.connect();

    // For a single free-tier web service. Off by default, so jobs stay out of the API process.
    const embeddedWorker = RUN_WORKER_IN_API === "true" ? await import("./worker") : null;
    await embeddedWorker?.startEmbeddedWorker();

    const app = express();

    const queueDashboardEnabled = ENABLE_QUEUE_DASHBOARD === "true";
    const queueDashboardConfigured =
        Boolean(QUEUE_DASHBOARD_USER) && Boolean(QUEUE_DASHBOARD_PASSWORD);

    if (queueDashboardEnabled && !queueDashboardConfigured) {
        throw new Error(
            "ENABLE_QUEUE_DASHBOARD is true but QUEUE_DASHBOARD_USER/QUEUE_DASHBOARD_PASSWORD are not set"
        );
    }

    if (queueDashboardEnabled && queueDashboardConfigured) {
        const serverAdapter = new ExpressAdapter();
        serverAdapter.setBasePath("/admin/queues");

        createBullBoard({
            queues: [new BullMQAdapter(emailQueue), new BullMQAdapter(outreachQueue)],
            serverAdapter: serverAdapter,
        });

        app.use("/admin/queues", queueDashboardAuth, serverAdapter.getRouter());
    }

    // Baseline response headers. `crossOriginResourcePolicy` is relaxed because the dashboard is
    // served from another origin.
    app.use(
        helmet({
            crossOriginResourcePolicy: { policy: "cross-origin" },
            hsts: NODE_ENV === "production" ? undefined : false,
        })
    );

    const corsOrigin = CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean);
    app.use(cors({ origin: corsOrigin, credentials: true }));

    app.use(express.json());
    app.use(morgan(NODE_ENV === "production" ? "combined" : "dev", { stream: { write: (line) => process.stdout.write(redactTokens(line)) } }));
    app.use(cookieParser());
    app.use(visitorIdMiddleware);
    app.use(globalLimiter);

    // Reports the dependency, not just the process: a 200 while Postgres is unreachable would keep
    // a load balancer sending traffic to an instance that can't serve a request.
    app.get("/health", async (_req, res) => {
        const [postgresUp, redisUp] = await Promise.all([
            pool.query("SELECT 1").then(() => true, () => false),
            // Without Redis no job can be queued, so work would be accepted and never processed.
            Promise.race([
                redisConnection.ping().then((reply) => reply === "PONG", () => false),
                new Promise<boolean>((resolve) => setTimeout(() => resolve(false), HEALTH_REDIS_TIMEOUT_MS)),
            ]),
        ]);
        const healthy = postgresUp && redisUp;

        return res.status(healthy ? 200 : 503).json(
            ok({
                status: healthy ? "ok" : "degraded",
                postgres: postgresUp ? "up" : "down",
                redis: redisUp ? "up" : "down",
            })
        );
    });

    app.use("/auth", authRoutes);
    app.use("/session", sessionRoutes);
    app.use("/", outreachRoutes);

    // Registered before listening, so a request can never arrive at a server whose 404 and error
    // handlers aren't mounted yet.
    app.use(notFound);
    app.use(errorHandler);

    const server = app.listen(PORT, () => {
        console.log(`Server is listening to the port: ${PORT}`);
    });

    // Stop accepting connections, let in-flight requests finish, then close the database.
    const shutdown = (reason: string) => {
        console.log(`[shutdown] ${reason} — closing`);
        setTimeout(() => {
            console.error("[shutdown] timed out");
            process.exit(1);
        }, SHUTDOWN_TIMEOUT_MS).unref();

        server.close(async () => {
            await embeddedWorker?.closeWorkers();
            await cache.close();
            await emailQueue.close();
            await outreachQueue.close();
            redisConnection.disconnect();
            await db.close();
            console.log("[shutdown] complete");
            process.exit(0);
        });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((error) => {
    console.error("[startup] failed:", error);
    process.exit(1);
});

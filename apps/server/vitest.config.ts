import { defineConfig } from "vitest/config";

// Values for the modules that read configuration on import. Tests never reach a real service.
export default defineConfig({
    test: {
        include: ["src/**/*.test.ts"],
        env: {
            PORT: "5000",
            NODE_ENV: "test",
            CORS_ORIGIN: "http://localhost:5173",
            DATABASE_URL: "postgresql://test:test@127.0.0.1:1/test",
            REDIS_HOST: "127.0.0.1",
            REDIS_PORT: "1",
            JWT_SECRET: "a".repeat(32),
            JWT_REFRESH_SECRET: "b".repeat(32),
        },
    },
});

import { config } from "@repo/eslint-config/base";

export default [
    ...config,
    { ignores: ["dist/**", "migrations/**", "src/prisma/contract.d.ts"] },
    {
        // The API reads its settings through constants/env.ts, loaded from .env by dotenv.
        rules: { "turbo/no-undeclared-env-vars": "off" },
    },
];

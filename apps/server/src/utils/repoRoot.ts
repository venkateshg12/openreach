import { existsSync } from "node:fs";
import path from "node:path";

/** The repo root: the nearest folder above the working directory that holds pnpm-workspace.yaml. */
export const repoRoot = (start = process.cwd()): string => {
    let dir = path.resolve(start);
    while (!existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
        const parent = path.dirname(dir);
        if (parent === dir) throw new Error(`no pnpm-workspace.yaml above ${start}`);
        dir = parent;
    }
    return dir;
};

import crypto from "node:crypto";
import { TOKEN_ENCRYPTION_KEY } from "../constants/env";

/*
  AES-256-GCM for secrets stored in Postgres (Gmail refresh tokens). Output: iv.tag.ciphertext, each
  base64url. A database dump alone can't send mail as anyone; the key lives only in the environment.
 */

const key = () => {
    if (!/^[0-9a-f]{64}$/i.test(TOKEN_ENCRYPTION_KEY)) throw new Error("TOKEN_ENCRYPTION_KEY must be 64 hex characters (openssl rand -hex 32)");
    return Buffer.from(TOKEN_ENCRYPTION_KEY, "hex");
};

export const encryptSecret = (plain: string): string => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
};

export const decryptSecret = (sealed: string): string => {
    const [iv, tag, data] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
    if (!iv || !tag || !data) throw new Error("malformed secret");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
};

import { describe, expect, it } from "vitest";
import { createVerificationToken, redactTokens } from "./verificationToken";

describe("redactTokens", () => {
    it("hides a token in the request URL and in the Referer", () => {
        const { token } = createVerificationToken();
        const line = `"POST /auth/password/reset/${token} HTTP/1.1" 200 60 "https://app.example/password/reset/${token}"`;
        expect(redactTokens(line)).toBe('"POST /auth/password/reset/[token] HTTP/1.1" 200 60 "https://app.example/password/reset/[token]"');
    });

    it("leaves ordinary lines alone", () => {
        const line = '"GET /people/036839fb-9998-4d6e-90c3-1a92635e8ba6 HTTP/1.1" 200 72';
        expect(redactTokens(line)).toBe(line);
    });
});

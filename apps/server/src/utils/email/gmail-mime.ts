import crypto from "node:crypto";
import { z } from "zod";
import { appErrorCode } from "../../constants/appErrorCode";
import { BAD_GATEWAY, BAD_REQUEST, type HttpStatusCode, TOO_MANY_REQUESTS } from "../../constants/http";
import { AppError } from "../errors/appError";

/*
  MIME construction and Google error mapping for the Gmail API, copied from the e-commerce Gmail
  sender (apps/backends/mongo/src/services/gmail.service.ts, running and tested there). Adapted: the
  From address is a parameter, because openReach sends both as the app and as a user's own Gmail.
 */

const hasText = (value?: string) => Boolean(value?.trim());

// Header values must be a single line: a CR/LF here is how header injection happens.
const singleLine = z.string().trim().refine((value) => !/[\r\n]/.test(value), "Must be a single line");
// An RFC 2822 message id, "<local@host>": one token, no spaces, so it can't smuggle in a header.
const msgId = z.string().trim().regex(/^<[^<>\s@]+@[^<>\s@]+>$/, "Invalid Message-ID");

export const mailSchema = z
    .object({
        from: z.string().trim().email(),
        fromName: z.string().optional(),
        to: z.string().trim().email("Invalid recipient email address"),
        subject: singleLine.pipe(z.string().min(1, "Subject is required").max(300, "Subject is too long")),
        text: z.string().optional(),
        html: z.string().optional(),
        // Threading: our own Message-ID, and the message this one replies to.
        messageId: msgId.optional(),
        inReplyTo: msgId.optional(),
        // Files, already base64. Type and name are checked again here because they go into headers.
        attachments: z
            .array(
                z.object({
                    filename: z.string().trim().min(1).max(200),
                    mimeType: z.string().regex(/^[a-z]+\/[a-z0-9.+-]+$/i, "Invalid attachment type"),
                    contentBase64: z.string().regex(/^[A-Za-z0-9+/]*={0,2}$/, "Attachment must be base64"),
                }),
            )
            .max(9)
            .optional(),
    })
    .refine((email) => hasText(email.text) || hasText(email.html), { message: "Provide a text body, an html body, or both", path: ["text"] });

export type Mail = z.input<typeof mailSchema>;

const CRLF = "\r\n";
const isAscii = (value: string) => /^[\x20-\x7e]*$/.test(value);

// RFC 2047 encoded-words are capped at 75 characters, so long non-ASCII values are split on
// character boundaries (never mid-code-point) into several words.
const encodeHeaderValue = (value: string): string => {
    if (isAscii(value)) return value;
    const MAX_CHUNK_BYTES = 45;
    const words: string[] = [];
    let chunk = "";
    for (const char of value) {
        if (Buffer.byteLength(chunk + char) > MAX_CHUNK_BYTES) {
            words.push(chunk);
            chunk = "";
        }
        chunk += char;
    }
    if (chunk) words.push(chunk);
    return words.map((word) => `=?UTF-8?B?${Buffer.from(word, "utf8").toString("base64")}?=`).join(`${CRLF} `);
};

const formatFromHeader = (address: string, rawName?: string): string => {
    const name = (rawName ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (!name) return address;
    const displayName = isAscii(name) ? `"${name.replace(/(["\\])/g, "\\$1")}"` : encodeHeaderValue(name);
    return `${displayName} <${address}>`;
};

const encodeBody = (content: string) =>
    Buffer.from(content, "utf8")
        .toString("base64")
        .replace(/.{1,76}/g, "$&" + CRLF)
        .trimEnd();

/*
  Attachment headers. The name is reduced to safe printable characters for the plain filename= and
  given in full (UTF-8, percent-encoded, RFC 2231) as filename*=, so no name can break out of its header.
 */
const asciiFilename = (name: string) => name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;\r\n]/g, "_").trim() || "attachment";
const rfc2231 = (name: string) => encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

const attachmentPart = (a: { filename: string; mimeType: string; contentBase64: string }) => {
    const plain = asciiFilename(a.filename);
    const params = `filename="${plain}"; filename*=UTF-8''${rfc2231(a.filename)}`;
    return [
        `Content-Type: ${a.mimeType}; name="${plain}"`,
        `Content-Disposition: attachment; ${params}`,
        "Content-Transfer-Encoding: base64",
        "",
        a.contentBase64.replace(/.{1,76}/g, "$&" + CRLF).trimEnd(),
    ].join(CRLF);
};

const bodyPart = (contentType: "text/plain" | "text/html", content: string) =>
    [`Content-Type: ${contentType}; charset="UTF-8"`, "Content-Transfer-Encoding: base64", "", encodeBody(content)].join(CRLF);

export const buildMimeMessage = (input: Mail): string => {
    const { from, fromName, to, subject, text, html, messageId, inReplyTo, attachments } = mailSchema.parse(input);
    const headers = [
        `From: ${formatFromHeader(from, fromName)}`,
        `To: ${to}`,
        `Subject: ${encodeHeaderValue(subject)}`,
        ...(messageId ? [`Message-ID: ${messageId}`] : []),
        ...(inReplyTo ? [`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`] : []),
        "MIME-Version: 1.0",
    ];
    const textBody = hasText(text) ? text! : undefined;
    const htmlBody = hasText(html) ? html! : undefined;
    // The readable part: one body, or plain text and HTML as alternatives.
    let content: string;
    if (!textBody || !htmlBody) {
        const [contentType, body] = htmlBody ? (["text/html", htmlBody] as const) : (["text/plain", textBody!] as const);
        content = bodyPart(contentType, body);
    } else {
        const alt = `alt_${crypto.randomBytes(16).toString("hex")}`;
        content = [
            `Content-Type: multipart/alternative; boundary="${alt}"`,
            "",
            `--${alt}`,
            bodyPart("text/plain", textBody),
            `--${alt}`,
            bodyPart("text/html", htmlBody),
            `--${alt}--`,
            "",
        ].join(CRLF);
    }
    if (!attachments?.length) return [...headers, content].join(CRLF);

    // With files: multipart/mixed, the readable part first, then one part per file.
    const mixed = `mixed_${crypto.randomBytes(16).toString("hex")}`;
    return [
        ...headers,
        `Content-Type: multipart/mixed; boundary="${mixed}"`,
        "",
        `--${mixed}`,
        content,
        ...attachments.flatMap((a) => [`--${mixed}`, attachmentPart(a)]),
        `--${mixed}--`,
        "",
    ].join(CRLF);
};

export const toRawMessage = (mail: Mail) => Buffer.from(buildMimeMessage(mail), "utf8").toString("base64url");

type GoogleErrorShape = { code?: string | number; response?: { status?: number; data?: { error?: unknown } } };

/*
  Reduces a googleapis failure to an AppError. The raw error is never logged or returned: a Gaxios
  error carries the request config, including the Authorization header and the client secret.
 */
export const toGmailAppError = (error: unknown): AppError => {
    if (error instanceof AppError) return error;
    const { code, response } = (error ?? {}) as GoogleErrorShape;
    const status = response?.status;
    const body = response?.data?.error;
    const oauthError = typeof body === "string" ? body : undefined;
    const apiReason =
        typeof body === "object" && body !== null
            ? ((body as { errors?: { reason?: string }[] }).errors?.[0]?.reason ?? (body as { status?: string }).status)
            : undefined;

    console.error("[gmail] Failed to send email", { status, code, oauthError, apiReason });
    const fail = (httpStatus: HttpStatusCode, message: string, errorCode: appErrorCode) => new AppError(httpStatus, message, errorCode);

    if (oauthError === "invalid_grant" || oauthError === "invalid_client" || oauthError === "unauthorized_client" || status === 401) {
        return fail(BAD_GATEWAY, "Gmail authorization is invalid or has expired; reconnect Gmail in Settings", appErrorCode.GmailAuthInvalid);
    }
    if (status === 429 || (status === 403 && /ratelimit|dailylimit|quota/i.test(apiReason ?? ""))) {
        return fail(TOO_MANY_REQUESTS, "Gmail sending limit reached; try again later", appErrorCode.GmailSendFailed);
    }
    if (status === 400) return fail(BAD_REQUEST, "Gmail rejected the message; check the recipient and content", appErrorCode.GmailSendFailed);
    if (status === 403) {
        return fail(BAD_GATEWAY, "Gmail denied the request; check the Gmail API is enabled and the gmail.send scope was granted", appErrorCode.GmailSendFailed);
    }
    return fail(BAD_GATEWAY, "Failed to send email through Gmail", appErrorCode.GmailSendFailed);
};

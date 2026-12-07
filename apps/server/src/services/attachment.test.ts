import { describe, expect, it } from "vitest";
import { buildMimeMessage } from "../utils/email/gmail-mime";
import { checkAttachment, cleanFilename } from "./attachment.service";

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100, 1)]);
const pdf = Buffer.from("%PDF-1.7\n...");

describe("checkAttachment", () => {
    it("accepts allowed types whose bytes match their extension", () => {
        expect(checkAttachment("photo.PNG", png)).toEqual({ ok: true, filename: "photo.PNG", mimeType: "image/png" });
        expect(checkAttachment("cv.pdf", pdf)).toMatchObject({ ok: true, mimeType: "application/pdf" });
        expect(checkAttachment("notes.txt", Buffer.from("hello"))).toMatchObject({ ok: true, mimeType: "text/plain" });
    });
    it("refuses types that aren't allowed", () => {
        expect(checkAttachment("setup.exe", Buffer.from("MZ..."))).toMatchObject({ ok: false });
        expect(checkAttachment("page.html", Buffer.from("<html>"))).toMatchObject({ ok: false });
        expect(checkAttachment("logo.svg", Buffer.from("<svg>"))).toMatchObject({ ok: false });
        expect(checkAttachment("noextension", pdf)).toMatchObject({ ok: false });
    });
    it("refuses a renamed file whose bytes don't match", () => {
        expect(checkAttachment("invoice.pdf", Buffer.from("MZ\x90\x00 not a pdf"))).toMatchObject({ ok: false });
        expect(checkAttachment("readme.txt", Buffer.from([0x4d, 0x5a, 0x00, 0x01]))).toMatchObject({ ok: false });
    });
    it("refuses files of 1 MB or more, and empty files", () => {
        const big = Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(1024 * 1024)]);
        expect(checkAttachment("big.pdf", big)).toMatchObject({ ok: false });
        expect(checkAttachment("just-under.pdf", big.subarray(0, 1024 * 1024 - 1))).toMatchObject({ ok: true });
        expect(checkAttachment("empty.txt", Buffer.alloc(0))).toMatchObject({ ok: false });
    });
});

describe("cleanFilename", () => {
    it("drops folders and control characters, keeps the extension when shortening", () => {
        expect(cleanFilename("../../etc/passwd.txt")).toBe("passwd.txt");
        expect(cleanFilename("C:\\Users\\me\\cv.pdf")).toBe("cv.pdf");
        expect(cleanFilename("bad\r\nname.pdf")).toBe("badname.pdf");
        const long = cleanFilename(`${"a".repeat(300)}.pdf`);
        expect(long.length).toBeLessThanOrEqual(200);
        expect(long.endsWith(".pdf")).toBe(true);
    });
});

describe("buildMimeMessage with attachments", () => {
    const base = { from: "me@gmail.com", to: "me@gmail.com", subject: "Hi", text: "Body" };

    it("builds multipart/mixed with the text first and one part per file", () => {
        const raw = buildMimeMessage({ ...base, attachments: [{ filename: "cv.pdf", mimeType: "application/pdf", contentBase64: pdf.toString("base64") }] });
        expect(raw).toMatch(/Content-Type: multipart\/mixed; boundary="mixed_[0-9a-f]+"/);
        expect(raw.indexOf("text/plain")).toBeLessThan(raw.indexOf("application/pdf"));
        expect(raw).toContain('Content-Disposition: attachment; filename="cv.pdf"');
        expect(raw).toContain(pdf.toString("base64"));
    });
    it("keeps a plain message unchanged when there are no files", () => {
        expect(buildMimeMessage(base)).not.toContain("multipart/mixed");
    });
    it("can't be used to inject headers through a file name", () => {
        const raw = buildMimeMessage({ ...base, attachments: [{ filename: 'x.pdf"\r\nBcc: evil@x.com', mimeType: "application/pdf", contentBase64: "JVBERi0=" }] });
        expect(raw).not.toMatch(/^Bcc:/m);
    });
    it("encodes non-ASCII names for mail clients", () => {
        const raw = buildMimeMessage({ ...base, attachments: [{ filename: "résumé.pdf", mimeType: "application/pdf", contentBase64: "JVBERi0=" }] });
        expect(raw).toContain("filename*=UTF-8''r%C3%A9sum%C3%A9.pdf");
    });
    it("refuses an attachment type that could break the header", () => {
        expect(() => buildMimeMessage({ ...base, attachments: [{ filename: "a.pdf", mimeType: "text/plain\r\nBcc: x@y.z", contentBase64: "" }] })).toThrow();
    });
});

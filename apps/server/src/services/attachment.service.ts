import crypto from "node:crypto";
import { ATTACHMENT_LIMITS, ATTACHMENT_TYPES, extensionOf, formatBytes, type AttachmentInfo } from "@repo/types";
import { BAD_REQUEST, CONFLICT, NOT_FOUND } from "../constants/http";
import { orm, pool } from "../prisma/db";
import appAssert from "../utils/errors/appAssert";

/*
  Files attached to a draft. Fewer than 10 per draft and each under 1 MB (ATTACHMENT_LIMITS). A file's
  type comes from its extension AND its first bytes, so a renamed program isn't accepted as a PDF.
  Only the draft's owner can add, list, download or remove them.
 */

const EDITABLE = ["draft", "failed", "scheduled"];

const startsWith = (buf: Buffer, bytes: number[], offset = 0) => bytes.every((b, i) => buf[offset + i] === b);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // docx, xlsx, pptx are zip containers
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]; // legacy doc, xls, ppt

// What the first bytes of each allowed type must look like.
const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
    png: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]),
    jpg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
    jpeg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
    gif: (b) => startsWith(b, ascii("GIF8")),
    webp: (b) => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WEBP"), 8),
    pdf: (b) => startsWith(b, ascii("%PDF-")),
    docx: (b) => startsWith(b, ZIP),
    xlsx: (b) => startsWith(b, ZIP),
    pptx: (b) => startsWith(b, ZIP),
    doc: (b) => startsWith(b, OLE),
    xls: (b) => startsWith(b, OLE),
    ppt: (b) => startsWith(b, OLE),
    // Text files: no NUL bytes, which binaries almost always contain.
    txt: (b) => !b.subarray(0, 8192).includes(0),
    csv: (b) => !b.subarray(0, 8192).includes(0),
    md: (b) => !b.subarray(0, 8192).includes(0),
};

/** A display-safe name: no folders, no control characters, at most 200 characters with its extension kept. */
export const cleanFilename = (name: string) => {
    // eslint-disable-next-line no-control-regex -- stripping control characters is the point
    const base = (name.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (base.length <= 200) return base || "attachment";
    const ext = extensionOf(base);
    return `${base.slice(0, 199 - ext.length)}.${ext}`;
};

export type AttachmentCheck = { ok: true; filename: string; mimeType: string } | { ok: false; reason: string };

/** Pure, so it's unit-tested: is this file allowed, and what type does the email declare for it? */
export const checkAttachment = (originalName: string, data: Buffer): AttachmentCheck => {
    const filename = cleanFilename(originalName);
    const ext = extensionOf(filename);
    const mimeType = ATTACHMENT_TYPES[ext];
    if (!mimeType) return { ok: false, reason: `"${filename}": this file type can't be attached. Use images, PDFs, Word, Excel, PowerPoint or text files.` };
    if (data.length === 0) return { ok: false, reason: `"${filename}" is empty.` };
    if (data.length >= ATTACHMENT_LIMITS.maxFileBytes) return { ok: false, reason: `"${filename}" is ${formatBytes(data.length)}; each file must be under 1 MB.` };
    if (!SIGNATURES[ext]!(data)) return { ok: false, reason: `"${filename}" doesn't look like a real .${ext} file.` };
    return { ok: true, filename, mimeType };
};

const ownDraft = async (userId: string, draftId: string) => {
    const draft = await orm.Draft.where({ id: draftId, userId }).select("id", "status").first();
    appAssert(draft, NOT_FOUND, "Draft not found");
    return draft;
};

export const listAttachments = async (draftId: string): Promise<AttachmentInfo[]> =>
    orm.DraftAttachment.where({ draftId }).select("id", "filename", "mimeType", "size").orderBy((a) => a.createdAt.asc()).all();

/** Adds files to a draft. All-or-nothing: if any file is refused, none is stored. */
export const addAttachments = async (userId: string, draftId: string, files: { originalname: string; buffer: Buffer }[]) => {
    appAssert(files.length > 0, BAD_REQUEST, "Choose at least one file");
    const draft = await ownDraft(userId, draftId);
    appAssert(EDITABLE.includes(draft.status), CONFLICT, `A ${draft.status} email can't be changed`);

    const checked = files.map((f) => ({ check: checkAttachment(f.originalname, f.buffer), data: f.buffer }));
    const refused = checked.find((c) => !c.check.ok);
    appAssert(!refused, BAD_REQUEST, refused && !refused.check.ok ? refused.check.reason : "File refused");

    // Count and insert under a per-draft lock, so two uploads at once can't pass 9 files together.
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`openreach:attach:${draftId}`]);
        const { rows } = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM "DraftAttachment" WHERE "draftId" = $1`, [draftId]);
        const room = ATTACHMENT_LIMITS.maxFiles - rows[0]!.n;
        if (checked.length > room) {
            await client.query("ROLLBACK");
            appAssert(false, BAD_REQUEST, room > 0 ? `You can add ${room} more file${room === 1 ? "" : "s"} (at most ${ATTACHMENT_LIMITS.maxFiles} per email).` : `This email already has ${ATTACHMENT_LIMITS.maxFiles} files, the most allowed.`);
        }
        for (const { check, data } of checked) {
            if (!check.ok) continue;
            await client.query(
                `INSERT INTO "DraftAttachment" (id, "draftId", filename, "mimeType", size, "dataBase64") VALUES ($1, $2, $3, $4, $5, $6)`,
                [crypto.randomUUID(), draftId, check.filename, check.mimeType, data.length, data.toString("base64")],
            );
        }
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
    } finally {
        client.release();
    }
    return listAttachments(draftId);
};

export const removeAttachment = async (userId: string, draftId: string, attachmentId: string) => {
    const draft = await ownDraft(userId, draftId);
    appAssert(EDITABLE.includes(draft.status), CONFLICT, `A ${draft.status} email can't be changed`);
    const deleted = await orm.DraftAttachment.where({ id: attachmentId, draftId }).delete();
    appAssert(deleted, NOT_FOUND, "Attachment not found");
    return listAttachments(draftId);
};

/** The file itself, for preview and download. Sent emails keep theirs, so these stay readable. */
export const getAttachmentFile = async (userId: string, draftId: string, attachmentId: string) => {
    await ownDraft(userId, draftId);
    const a = await orm.DraftAttachment.where({ id: attachmentId, draftId }).first();
    appAssert(a, NOT_FOUND, "Attachment not found");
    return { filename: a.filename, mimeType: a.mimeType, data: Buffer.from(a.dataBase64, "base64") };
};

/** What performSend puts in the email. */
export const attachmentsForSend = async (draftId: string) =>
    (await orm.DraftAttachment.where({ draftId }).select("filename", "mimeType", "dataBase64").orderBy((a) => a.createdAt.asc()).all()).map((a) => ({
        filename: a.filename,
        mimeType: a.mimeType,
        contentBase64: a.dataBase64,
    }));

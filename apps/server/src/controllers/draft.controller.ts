import { z } from "zod";
import { CREATED, NO_CONTENT, OK } from "../constants/http";
import { createDrafts, createFollowUp, deleteDraft, getDraft, getTemplate, listDrafts, regenerateDraft, saveTemplate, updateDraft } from "../services/draft.service";
import { cancelSchedule, sendDraft } from "../services/send.service";
import { addAttachments, getAttachmentFile, removeAttachment } from "../services/attachment.service";
import { ok } from "../utils/api/apiEnvelope";
import { catchError } from "../utils/errors/catchError";

const idSchema = z.string().uuid({ message: "Invalid id" });
const boxSchema = z.enum(["drafts", "outbox"]).default("drafts");

export const listDraftsHandler = catchError(async (req, res) => res.status(OK).json(ok(await listDrafts(req.userId, boxSchema.parse(req.query.box)))));
export const createDraftsHandler = catchError(async (req, res) => res.status(CREATED).json(ok(await createDrafts(req.userId, req.body))));
export const getDraftHandler = catchError(async (req, res) => res.status(OK).json(ok(await getDraft(req.userId, idSchema.parse(req.params.id)))));
export const updateDraftHandler = catchError(async (req, res) => res.status(OK).json(ok(await updateDraft(req.userId, idSchema.parse(req.params.id), req.body))));
export const regenerateDraftHandler = catchError(async (req, res) => res.status(OK).json(ok(await regenerateDraft(req.userId, idSchema.parse(req.params.id)))));
export const sendDraftHandler = catchError(async (req, res) => res.status(OK).json(ok(await sendDraft(req.userId, idSchema.parse(req.params.id), req.body))));
export const unscheduleDraftHandler = catchError(async (req, res) => res.status(OK).json(ok(await cancelSchedule(req.userId, idSchema.parse(req.params.id)))));
export const deleteDraftHandler = catchError(async (req, res) => {
    await deleteDraft(req.userId, idSchema.parse(req.params.id));
    return res.status(NO_CONTENT).end();
});
export const followUpHandler = catchError(async (req, res) => res.status(CREATED).json(ok(await createFollowUp(req.userId, idSchema.parse(req.params.founderId)))));
export const addAttachmentsHandler = catchError(async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    return res.status(CREATED).json(ok(await addAttachments(req.userId, idSchema.parse(req.params.id), files)));
});
export const removeAttachmentHandler = catchError(async (req, res) =>
    res.status(OK).json(ok(await removeAttachment(req.userId, idSchema.parse(req.params.id), idSchema.parse(req.params.attachmentId)))),
);
export const downloadAttachmentHandler = catchError(async (req, res) => {
    const file = await getAttachmentFile(req.userId, idSchema.parse(req.params.id), idSchema.parse(req.params.attachmentId));
    // Uploaded content is never run as a page: images show inline, everything else downloads, and the
    // sandbox CSP and nosniff stop a browser from treating it as anything else.
    const inline = file.mimeType.startsWith("image/");
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Length", String(file.data.length));
    res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.status(OK).end(file.data);
});
export const getTemplateHandler = catchError(async (req, res) => res.status(OK).json(ok(await getTemplate(req.userId))));
export const saveTemplateHandler = catchError(async (req, res) => res.status(OK).json(ok(await saveTemplate(req.userId, req.body))));

import { z } from "zod";
import { BAD_REQUEST, OK } from "../constants/http";
import { computeMatches } from "../services/match.service";
import { extractProfileFromPdf, extractProfileFromText, getProfile, saveProfile } from "../services/profile.service";
import { ok } from "../utils/api/apiEnvelope";
import appAssert from "../utils/errors/appAssert";
import { catchError } from "../utils/errors/catchError";

const textSchema = z.object({ text: z.string().min(40).max(30_000) });

export const getProfileHandler = catchError(async (req, res) => {
    const profile = await getProfile(req.userId);
    if (!profile) return res.status(OK).json(ok(null));
    const { embedding: _e, cvText: _c, ...rest } = profile;
    return res.status(OK).json(ok(rest));
});

// POST /profile/extract — a PDF (multipart "cv") or pasted text; returns a draft for the user to review.
export const extractProfileHandler = catchError(async (req, res) => {
    const file = req.file as Express.Multer.File | undefined;
    let extraction;
    if (file) extraction = await extractProfileFromPdf(file.buffer);
    else {
        const parsed = textSchema.safeParse(req.body);
        appAssert(parsed.success, BAD_REQUEST, "Upload a PDF CV or paste its text");
        extraction = await extractProfileFromText(parsed.data.text);
    }
    return res.status(OK).json(ok({ profile: extraction.profile, method: extraction.method, model: extraction.model, cvText: extraction.cvText }));
});

// PUT /profile — saves the reviewed profile and re-ranks everyone.
export const saveProfileHandler = catchError(async (req, res) => {
    const cvText = typeof req.body?.cvText === "string" ? String(req.body.cvText).slice(0, 12_000) : undefined;
    const saved = await saveProfile(req.userId, req.body?.profile ?? req.body, { cvText, source: cvText ? "cv" : undefined });
    const ranked = await computeMatches(req.userId);
    const { embedding: _e, cvText: _c, ...rest } = saved;
    return res.status(OK).json(ok({ profile: rest, ranked }));
});

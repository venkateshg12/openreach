import { z } from "zod";
import { OK } from "../constants/http";
import { dashboard } from "../services/dashboard.service";
import { listCards, listMeetings, updateCard } from "../services/pipeline.service";
import { ok } from "../utils/api/apiEnvelope";
import { catchError } from "../utils/errors/catchError";

const idSchema = z.string().uuid({ message: "Invalid id" });

export const listCardsHandler = catchError(async (req, res) => res.status(OK).json(ok(await listCards(req.userId))));
export const updateCardHandler = catchError(async (req, res) => res.status(OK).json(ok(await updateCard(req.userId, idSchema.parse(req.params.id), req.body))));
export const listMeetingsHandler = catchError(async (req, res) => res.status(OK).json(ok(await listMeetings(req.userId))));
export const dashboardHandler = catchError(async (req, res) => res.status(OK).json(ok(await dashboard(req.userId))));

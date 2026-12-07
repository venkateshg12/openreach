import { peopleQuerySchema } from "@repo/types";
import { z } from "zod";
import { OK } from "../constants/http";
import { computeMatches, filterOptions, getPerson, listPeople } from "../services/match.service";
import { ok } from "../utils/api/apiEnvelope";
import { catchError } from "../utils/errors/catchError";

const idSchema = z.string().uuid({ message: "Invalid id" });

export const listPeopleHandler = catchError(async (req, res) => {
    const { data, meta } = await listPeople(req.userId, peopleQuerySchema.parse(req.query));
    return res.status(OK).json(ok(data, meta));
});

export const getPersonHandler = catchError(async (req, res) => {
    return res.status(OK).json(ok(await getPerson(req.userId, idSchema.parse(req.params.founderId))));
});

export const filterOptionsHandler = catchError(async (_req, res) => res.status(OK).json(ok(await filterOptions())));

export const recomputeMatchesHandler = catchError(async (req, res) => res.status(OK).json(ok({ ranked: await computeMatches(req.userId) })));

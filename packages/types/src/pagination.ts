import { z } from "zod";

/*
  Page size for any listing. Capped so a caller can't ask for the whole collection in one request.
 */
export const paginationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(24),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// What a paginated response carries in the envelope's `meta`, alongside the rows in `data`.
export type PaginationMeta = {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
};

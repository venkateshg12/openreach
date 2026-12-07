import { useQuery } from "@tanstack/react-query";
import { getDraft } from "@/api/outreach";
import { qk } from "../queryKeys";

// Polls while the worker is writing or sending this draft.
export const useDraft = (id: string | undefined) =>
  useQuery({
    queryKey: qk.draft(id),
    queryFn: () => getDraft(id!),
    enabled: Boolean(id),
    refetchInterval: (q) => (q.state.data?.status === "generating" || q.state.data?.status === "sending" ? 2000 : false),
  });

import { useQuery } from "@tanstack/react-query";
import { getDrafts } from "@/api/outreach";
import { qk } from "../queryKeys";

// While any draft is being written by the worker, poll so it appears without a refresh.
export const useDrafts = (box: "drafts" | "outbox") =>
  useQuery({
    queryKey: qk.drafts(box),
    queryFn: () => getDrafts(box),
    refetchInterval: (q) => (q.state.data?.some((d) => d.status === "generating" || d.status === "sending") ? 2500 : false),
  });

import type { UpdatePipelineCardInput } from "@repo/types";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getDashboard, getMeetings, getPipeline, updatePipelineCard } from "@/api/outreach";
import queryClient from "@/lib/queryClient";
import type { PipelineCard } from "@/types";
import { qk } from "../queryKeys";

export const usePipeline = () => useQuery({ queryKey: qk.pipeline, queryFn: getPipeline });
export const useMeetings = () => useQuery({ queryKey: qk.meetings, queryFn: getMeetings });
export const useDashboard = () => useQuery({ queryKey: qk.dashboard, queryFn: getDashboard });

// Optimistic: a dragged card lands in its new column at once and rolls back if the server refuses.
export const useUpdateCard = () =>
  useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdatePipelineCardInput }) => updatePipelineCard(id, input),
    onMutate: async ({ id, input }) => {
      await queryClient.cancelQueries({ queryKey: qk.pipeline });
      const previous = queryClient.getQueryData<PipelineCard[]>(qk.pipeline);
      queryClient.setQueryData<PipelineCard[]>(qk.pipeline, (cards) => cards?.map((c) => (c.id === id ? ({ ...c, ...input } as PipelineCard) : c)));
      return { previous };
    },
    onError: (_e, _v, context) => context?.previous && queryClient.setQueryData(qk.pipeline, context.previous),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.pipeline });
      void queryClient.invalidateQueries({ queryKey: qk.meetings });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
    },
  });

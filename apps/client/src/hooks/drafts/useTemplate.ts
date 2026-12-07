import type { TemplateInput } from "@repo/types";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getTemplate, saveTemplate } from "@/api/outreach";
import queryClient from "@/lib/queryClient";
import { qk } from "../queryKeys";

export const useTemplate = () => useQuery({ queryKey: qk.template, queryFn: getTemplate });
export const useSaveTemplate = () =>
  useMutation({ mutationFn: (input: TemplateInput) => saveTemplate(input), onSuccess: (t) => queryClient.setQueryData(qk.template, t) });

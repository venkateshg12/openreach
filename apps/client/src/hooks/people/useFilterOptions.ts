import { useQuery } from "@tanstack/react-query";
import { getFilterOptions } from "@/api/outreach";
import { qk } from "../queryKeys";

export const useFilterOptions = () => useQuery({ queryKey: qk.filters, queryFn: getFilterOptions, staleTime: 10 * 60 * 1000 });

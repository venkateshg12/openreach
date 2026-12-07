import { useQuery } from "@tanstack/react-query";
import { getPerson } from "@/api/outreach";
import { qk } from "../queryKeys";

export const usePerson = (founderId: string | null | undefined) =>
  useQuery({ queryKey: qk.person(founderId ?? ""), queryFn: () => getPerson(founderId!), enabled: Boolean(founderId) });

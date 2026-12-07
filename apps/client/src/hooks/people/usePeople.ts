import type { PeopleQuery } from "@repo/types";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getPeople } from "@/api/outreach";
import { qk } from "../queryKeys";

export const usePeople = (query: Partial<PeopleQuery>) =>
  useQuery({ queryKey: qk.people(query), queryFn: () => getPeople(query), placeholderData: keepPreviousData });

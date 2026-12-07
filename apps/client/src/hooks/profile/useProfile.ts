import { useQuery } from "@tanstack/react-query";
import { getProfile } from "@/api/outreach";
import { qk } from "../queryKeys";

export const useProfile = () => useQuery({ queryKey: qk.profile, queryFn: getProfile });

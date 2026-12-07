import type { ProfileInput } from "@repo/types";
import { useMutation } from "@tanstack/react-query";
import { saveProfile } from "@/api/outreach";
import queryClient from "@/lib/queryClient";
import { qk } from "../queryKeys";

// Saving re-ranks everyone on the server, so every people view and the dashboard are stale after it.
export const useSaveProfile = () =>
  useMutation({
    mutationFn: (input: { profile: ProfileInput; cvText?: string }) => saveProfile(input.profile, input.cvText),
    onSuccess: (result) => {
      queryClient.setQueryData(qk.profile, result.profile);
      void queryClient.invalidateQueries({ queryKey: qk.peopleAll });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
    },
  });

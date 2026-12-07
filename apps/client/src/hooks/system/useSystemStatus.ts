import { useMutation, useQuery } from "@tanstack/react-query";
import { disconnectGmail, getGmailConnectUrl, getSystemStatus } from "@/api/outreach";
import queryClient from "@/lib/queryClient";
import { qk } from "../queryKeys";

export const useSystemStatus = () => useQuery({ queryKey: qk.status, queryFn: getSystemStatus });
export const useConnectGmail = () =>
  useMutation({ mutationFn: getGmailConnectUrl, onSuccess: ({ url }) => window.location.assign(url) });
export const useDisconnectGmail = () => useMutation({ mutationFn: disconnectGmail, onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.status }) });

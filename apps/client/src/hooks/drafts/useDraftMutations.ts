import type { AttachmentInfo, CreateDraftsInput, SendDraftInput, UpdateDraftInput } from "@repo/types";
import type { Draft } from "@/types";
import { useMutation } from "@tanstack/react-query";
import { addAttachments, createDrafts, createFollowUp, deleteDraft, regenerateDraft, removeAttachment, sendDraft, unscheduleDraft, updateDraft } from "@/api/outreach";
import queryClient from "@/lib/queryClient";
import { qk } from "../queryKeys";

const refreshOutreach = () => {
  void queryClient.invalidateQueries({ queryKey: qk.draftsAll });
  void queryClient.invalidateQueries({ queryKey: qk.dashboard });
  void queryClient.invalidateQueries({ queryKey: qk.peopleAll });
  void queryClient.invalidateQueries({ queryKey: qk.pipeline });
};

export const useCreateDrafts = () => useMutation({ mutationFn: (input: CreateDraftsInput) => createDrafts(input), onSuccess: refreshOutreach });
export const useUpdateDraft = () =>
  useMutation({ mutationFn: ({ id, input }: { id: string; input: UpdateDraftInput }) => updateDraft(id, input), onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.draftsAll }) });
export const useRegenerateDraft = () => useMutation({ mutationFn: (id: string) => regenerateDraft(id), onSuccess: refreshOutreach });
export const useSendDraft = () => useMutation({ mutationFn: ({ id, input }: { id: string; input: SendDraftInput }) => sendDraft(id, input), onSuccess: refreshOutreach });
export const useUnscheduleDraft = () => useMutation({ mutationFn: (id: string) => unscheduleDraft(id), onSuccess: refreshOutreach });
export const useDeleteDraft = () => useMutation({ mutationFn: (id: string) => deleteDraft(id), onSuccess: refreshOutreach });
export const useCreateFollowUp = () => useMutation({ mutationFn: (founderId: string) => createFollowUp(founderId), onSuccess: refreshOutreach });

// Attachments: the server returns the draft's new file list, which goes straight into the draft's cache.
const setAttachments = (draftId: string, attachments: AttachmentInfo[]) => {
  queryClient.setQueryData<Draft>(qk.draft(draftId), (d) => (d ? { ...d, attachments } : d));
  void queryClient.invalidateQueries({ queryKey: qk.drafts("drafts") });
};
export const useAddAttachments = () =>
  useMutation({ mutationFn: ({ draftId, files }: { draftId: string; files: File[] }) => addAttachments(draftId, files), onSuccess: (list, v) => setAttachments(v.draftId, list) });
export const useRemoveAttachment = () =>
  useMutation({ mutationFn: ({ draftId, attachmentId }: { draftId: string; attachmentId: string }) => removeAttachment(draftId, attachmentId), onSuccess: (list, v) => setAttachments(v.draftId, list) });

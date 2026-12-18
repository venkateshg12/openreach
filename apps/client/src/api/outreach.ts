import type { AttachmentInfo, CreateDraftsInput, PeopleQuery, ProfileInput, SendDraftInput, TemplateInput, UpdateDraftInput, UpdatePipelineCardInput } from "@repo/types";
import API from "@/lib/api";
import type {
  Dashboard, Draft, Extraction, FilterOptions, Meeting, PeopleMeta, PersonDetail, PersonRow, PipelineCard, Profile, SuccessResponse, SystemStatus, Template,
} from "@/types";

const data = <T>(p: Promise<{ data: SuccessResponse<T> }>) => p.then((r) => r.data.data);

// Profile
export const getProfile = () => data<Profile | null>(API.get("/profile"));
export const extractFromCv = (file: File) => {
  const form = new FormData();
  form.append("cv", file);
  return data<Extraction>(API.post("/profile/extract", form, { timeout: 240_000 }));
};
export const extractFromText = (text: string) => data<Extraction>(API.post("/profile/extract", { text }, { timeout: 240_000 }));
export const saveProfile = (profile: ProfileInput, cvText?: string) => data<{ profile: Profile; ranked: number }>(API.put("/profile", { profile, cvText }));

// People
export const getPeople = async (query: Partial<PeopleQuery>) => {
  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined && v !== ""));
  const r = await API.get<SuccessResponse<PersonRow[]>>("/people", { params });
  return { rows: r.data.data, meta: r.data.meta as unknown as PeopleMeta };
};
export const getPerson = (founderId: string) => data<PersonDetail>(API.get(`/people/${founderId}`));
export const getFilterOptions = () => data<FilterOptions>(API.get("/people/filters"));

// Drafts
export const getDrafts = (box: "drafts" | "outbox") => data<Draft[]>(API.get("/drafts", { params: { box } }));
export const getDraft = (id: string) => data<Draft>(API.get(`/drafts/${id}`));
export const createDrafts = (input: CreateDraftsInput) => data<{ created: number; skipped: number; draftIds: string[] }>(API.post("/drafts", input));
export const updateDraft = (id: string, input: UpdateDraftInput) => data<Draft>(API.patch(`/drafts/${id}`, input));
export const regenerateDraft = (id: string) => data<{ id: string; status: string }>(API.post(`/drafts/${id}/regenerate`));
export const sendDraft = (id: string, input: SendDraftInput) =>
  data<{ id: string; status: string; sentTo?: string; channel?: string; scheduledAt?: string; queued?: boolean }>(API.post(`/drafts/${id}/send`, input));
export const unscheduleDraft = (id: string) => data<{ id: string }>(API.post(`/drafts/${id}/unschedule`));
export const deleteDraft = (id: string) => API.delete(`/drafts/${id}`);
export const createFollowUp = (founderId: string) => data<Draft>(API.post(`/people/${founderId}/follow-up`));
export const addAttachments = (draftId: string, files: File[]) => {
  const form = new FormData();
  for (const f of files) form.append("files", f);
  return data<AttachmentInfo[]>(API.post(`/drafts/${draftId}/attachments`, form, { timeout: 120_000 }));
};
export const removeAttachment = (draftId: string, attachmentId: string) => data<AttachmentInfo[]>(API.delete(`/drafts/${draftId}/attachments/${attachmentId}`));
/** The file's bytes, with the session cookie (for thumbnails and downloads). */
export const getAttachmentBlob = (draftId: string, attachmentId: string) =>
  API.get<Blob>(`/drafts/${draftId}/attachments/${attachmentId}`, { responseType: "blob" }).then((r) => r.data);
export const getTemplate = () => data<Template>(API.get("/template"));
export const saveTemplate = (input: TemplateInput) => data<Template>(API.put("/template", input));

// Pipeline
export const getPipeline = () => data<PipelineCard[]>(API.get("/pipeline"));
export const updatePipelineCard = (id: string, input: UpdatePipelineCardInput) => data<PipelineCard>(API.patch(`/pipeline/${id}`, input));
export const getMeetings = () => data<Meeting[]>(API.get("/meetings"));
export const getDashboard = () => data<Dashboard>(API.get("/dashboard"));

// System
export const getSystemStatus = () => data<SystemStatus>(API.get("/system/status"));
export const getGmailConnectUrl = () => data<{ url: string }>(API.get("/gmail/connect"));
export const disconnectGmail = () => data<{ connected: boolean }>(API.delete("/gmail"));

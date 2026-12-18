import type { AttachmentInfo } from "@repo/types";
import type { MatchSignal, ProfileInput } from "@repo/types";

export type Profile = ProfileInput & { id: string; userId: string; source: string; createdAt: string; updatedAt: string };

export interface Extraction {
  profile: Partial<ProfileInput>;
  method: "llm" | "heuristic";
  model: string | null;
  cvText: string;
  // Lines ignored because they looked like instructions to an AI (or hidden text), for the user to check.
  removedLines: string[];
}

export interface EmailSummary { address: string; status: string; method: string }

export interface PersonRow {
  founderId: string;
  rank: number;
  score: number;
  connection: string;
  signals: MatchSignal[];
  name: string;
  role: string;
  location: string | null;
  education: { institution: string }[];
  startup: { id: string; name: string; sector: string; stage: string; city: string; website: string };
  email: EmailSummary | null;
  pipelineStage: string | null;
  draftStatus: string | null;
}

export interface PeopleMeta { page: number; limit: number; total: number; hasMore: boolean; poolSize: number }

export interface Edu { institution: string; degree?: string | null; field?: string | null; startYear?: number | null; endYear?: number | null }
export interface Job { company: string; title?: string | null; startYear?: number | null; endYear?: number | null }

export interface PersonDetail {
  id: string;
  name: string;
  role: string;
  location: string | null;
  bio: string | null;
  education: Edu[];
  experience: Job[];
  links: { kind: string; url: string }[];
  sourceUrls: string[];
  startup: {
    id: string; name: string; website: string; domain: string; sector: string; tags: string[]; stage: string; city: string; foundedYear: number | null;
    teamSize: string | null; fundingNote: string | null; description: string; techTags: string[]; hiring: boolean; careersUrl: string | null;
    ycBatch: string | null; whyListed: string; wantScore: number; sourceUrls: string[];
  };
  cofounders: { id: string; name: string; role: string }[];
  emails: { address: string; method: string; confidence: number; status: string; detail: string | null; evidenceUrl: string | null; checkedAt: string | null }[];
  match: { rank: number; score: number; connection: string; signals: MatchSignal[] } | null;
}

export interface CheckReport {
  ok?: boolean;
  unsupported?: string[];
  fabricatedHistory?: string[];
  method?: "llm" | "template";
  attempts?: number;
  editedByUser?: boolean;
}

export interface Draft {
  id: string;
  founderId: string;
  kind: "initial" | "follow_up";
  status: "generating" | "draft" | "scheduled" | "sending" | "sent" | "failed";
  subject: string;
  body: string;
  checkReport: CheckReport;
  modelUsed: string;
  intendedTo: string | null;
  /** On a single draft: how sure we are of intendedTo ("public", "valid", "catch_all", "unknown", …). */
  intendedStatus?: string | null;
  sentTo: string | null;
  scheduledAt: string | null;
  sentAt: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  person?: { name: string; role: string; startup: string } | null;
  /** On a single draft: its files. */
  attachments?: AttachmentInfo[];
  /** In the list: how many files it has. */
  attachmentCount?: number;
}

export interface PipelineCard {
  id: string;
  founderId: string;
  stage: "contacted" | "replied" | "meeting_set" | "completed" | "closed";
  nextStep: string | null;
  dueAt: string | null;
  meetingAt: string | null;
  notes: string | null;
  lastContactAt: string | null;
  history: { at: string; stage: string; note: string }[];
  updatedAt: string;
  person: { name: string; role: string; startup: string } | null;
}

export interface Meeting { id: string; founderId: string; meetingAt: string; stage: string; notes: string | null; person: PipelineCard["person"] }

export interface Dashboard {
  hasProfile: boolean;
  name: string | null;
  profileCompleteness: number;
  ranked: number;
  readyToSend: { count: number; items: { id: string; name: string; startup: string; subject: string }[] };
  generating: number;
  sent: { last28Days: number; today: number; dailyCap: number; total: number };
  scheduled: number;
  funnel: Record<string, number>;
  replyRate: number;
  activity: Record<string, number>;
  followUpsDue: { founderId: string; cardId: string; name: string; startup: string; lastContactAt: string | null }[];
}

export interface SystemStatus {
  models: { provider: string; model: string; configured: boolean }[];
  embeddings: boolean;
  gmail: { configured: boolean; connected: boolean; email: string | null; connectedAt: string | null; appSender: boolean; simulated: boolean };
  sendMode: string;
  dailySendCap: number;
}

export interface Template { subject: string; body: string; isDefault: boolean }
export interface FilterOptions { sectors: string[]; stages: string[]; cities: string[] }

// One place for query keys, so a mutation invalidates exactly what it changed.
export const qk = {
  // not "profile": the auth hooks already use that key for the signed-in user
  profile: ["background"] as const,
  people: (q: object) => ["people", q] as const,
  peopleAll: ["people"] as const,
  person: (id: string) => ["person", id] as const,
  filters: ["people-filters"] as const,
  drafts: (box: string) => ["drafts", box] as const,
  draftsAll: ["drafts"] as const,
  draft: (id: string | undefined) => ["drafts", "one", id] as const,
  pipeline: ["pipeline"] as const,
  meetings: ["meetings"] as const,
  dashboard: ["dashboard"] as const,
  status: ["system-status"] as const,
  template: ["template"] as const,
};

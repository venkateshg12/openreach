// Display helpers shared by the app pages (kept out of component files for react-refresh).

export const SIGNAL_LABEL: Record<string, string> = {
  same_institution: "Same school",
  same_employer: "Same employer",
  same_city: "City",
  sector_interest: "Sector you like",
  skill_overlap: "Shared tech",
  semantic: "Topic match",
  stage_fit: "Stage fit",
  role_fit: "Right founder for your role",
  hiring: "Hiring",
};

export const stageLabel = (s: string) =>
  ({ "pre-seed": "Pre-seed", seed: "Seed", "series-a": "Series A", "series-b": "Series B", "series-c": "Series C", growth: "Growth", public: "Public", unknown: "—" })[s] ?? s;

export const years = (s?: number | null, e?: number | null) => (s || e ? `${s ?? "?"} – ${e ?? "present"}` : "");

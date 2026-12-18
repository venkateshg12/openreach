import { z } from "zod";

/*
  The user's background. The CV extractor fills it, the user edits it, and matching and drafting only
  ever use what is saved here — so every claim an email makes about the sender traces back to it.
 */

// A description holds every bullet point of a job or project, one per line.
export const PROFILE_LIMITS = { projects: 6, achievements: 10, certifications: 10, links: 12, description: 1500 } as const;

const year = z.number().int().min(1950).max(2100).nullable().optional();
const shortText = z.string().trim().max(200);

export const educationSchema = z.object({
    institution: shortText.min(1),
    degree: shortText.optional().default(""),
    field: shortText.optional().default(""),
    location: shortText.optional().default(""),
    startYear: year,
    endYear: year,
});
export type Education = z.infer<typeof educationSchema>;

export const experienceSchema = z.object({
    company: shortText.min(1),
    title: shortText.optional().default(""),
    location: shortText.optional().default(""),
    startYear: year,
    endYear: year,
    description: z.string().trim().max(PROFILE_LIMITS.description).optional().default(""),
});
export type Experience = z.infer<typeof experienceSchema>;

const tagList = z.array(z.string().trim().min(1).max(60)).max(40).default([]);

/** Something the user built. Drafts pick one to mention, so every field here can end up in an email. */
export const projectSchema = z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(PROFILE_LIMITS.description).optional().default(""),
    tech: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
    // Empty, or a web address: the draft links it as written.
    link: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(300)]).optional().default(""),
});
export type Project = z.infer<typeof projectSchema>;

/** A profile link: a known platform ("GitHub", "LinkedIn") or a label the user chose. */
export const profileLinkSchema = z.object({
    label: z.string().trim().min(1).max(40),
    url: z.url({ protocol: /^https?$/ }).max(300),
});
export type ProfileLink = z.infer<typeof profileLinkSchema>;

/** Shown as fixed rows in the form; anything else is a custom link. */
export const LINK_PLATFORMS = ["Portfolio", "LinkedIn", "GitHub", "X (Twitter)"] as const;


export const STAGE_PREFERENCES = ["any", "early", "growth"] as const;

export const profileSchema = z.object({
    fullName: z.string().trim().min(1).max(120),
    email: z.union([z.literal(""), z.string().trim().toLowerCase().email().max(255)]).optional().default(""),
    headline: z.string().trim().max(200).optional().default(""),
    location: z.string().trim().max(120).optional().default(""),
    links: z.array(profileLinkSchema).max(PROFILE_LIMITS.links).default([]),
    education: z.array(educationSchema).max(10).default([]),
    experience: z.array(experienceSchema).max(20).default([]),
    projects: z.array(projectSchema).max(PROFILE_LIMITS.projects).default([]),
    // One line each ("Winner, Smart India Hackathon 2024"). Most CVs have none, and that's fine.
    achievements: z.array(z.string().trim().min(1).max(200)).max(PROFILE_LIMITS.achievements).default([]),
    // Just the certificate's name ("AWS Certified Cloud Practitioner"). Optional, like achievements.
    certifications: z.array(z.string().trim().min(1).max(200)).max(PROFILE_LIMITS.certifications).default([]),
    skills: tagList,
    interests: tagList,
    targetRoles: tagList,
    preferredSectors: tagList,
    preferredCities: tagList,
    stagePreference: z.enum(STAGE_PREFERENCES).default("any"),
    lookingFor: z.string().trim().max(500).optional().default(""),
});
export type ProfileInput = z.infer<typeof profileSchema>;

/** What the CV extractor returns: a draft profile for the user to review, never saved as is. */
export const extractedProfileSchema = profileSchema.partial().extend({
    fullName: z.string().trim().max(120).optional().default(""),
});
export type ExtractedProfile = z.infer<typeof extractedProfileSchema>;

export const SECTORS = [
    "AI/ML",
    "Developer Tools",
    "Fintech",
    "B2B SaaS",
    "Consumer",
    "HealthTech",
    "EdTech",
    "Climate",
    "Deeptech",
    "Commerce",
    "Logistics",
    "Mobility",
    "Gaming",
    "Media",
] as const;

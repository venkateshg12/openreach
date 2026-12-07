import { z } from "zod";

/*
  The user's background. The CV extractor fills it, the user edits it, and matching and drafting only
  ever use what is saved here — so every claim an email makes about the sender traces back to it.
 */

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
    description: z.string().trim().max(600).optional().default(""),
});
export type Experience = z.infer<typeof experienceSchema>;

const tagList = z.array(z.string().trim().min(1).max(60)).max(40).default([]);

export const STAGE_PREFERENCES = ["any", "early", "growth"] as const;

export const profileSchema = z.object({
    fullName: z.string().trim().min(1).max(120),
    headline: z.string().trim().max(200).optional().default(""),
    location: z.string().trim().max(120).optional().default(""),
    education: z.array(educationSchema).max(10).default([]),
    experience: z.array(experienceSchema).max(20).default([]),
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

import { DAILY_SEND_CAP } from "../constants/env";
import { orm } from "../prisma/db";
import { followUpsDue } from "./pipeline.service";

const DAY_MS = 24 * 3600 * 1000;
const day = (iso: string) => iso.slice(0, 10);

export const dashboard = async (userId: string) => {
    const [profile, drafts, cards, matches] = await Promise.all([
        orm.Profile.where({ userId }).select("id", "fullName", "skills", "interests", "targetRoles", "education", "experience").first(),
        orm.Draft.where({ userId }).include("founder", (f) => f.select("id", "name").include("startup", (s) => s.select("id", "name"))).all(),
        orm.PipelineCard.where({ userId }).select("stage", "history").all(),
        orm.Match.where({ userId }).aggregate((a) => ({ n: a.count() })),
    ]);

    const ready = drafts.filter((d) => d.status === "draft").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const sent = drafts.filter((d) => d.status === "sent" && d.sentAt);
    const since28 = Date.now() - 28 * DAY_MS;

    // Activity: sends and stage moves per day, last 365 days.
    const activity: Record<string, number> = {};
    for (const d of sent) activity[day(d.sentAt!)] = (activity[day(d.sentAt!)] ?? 0) + 1;
    for (const c of cards) {
        for (const h of (Array.isArray(c.history) ? c.history : []) as { at: string; stage: string }[]) {
            if (h.stage !== "contacted") activity[day(h.at)] = (activity[day(h.at)] ?? 0) + 1;
        }
    }

    const funnel = { contacted: 0, replied: 0, meeting_set: 0, completed: 0, closed: 0 } as Record<string, number>;
    for (const c of cards) funnel[c.stage] = (funnel[c.stage] ?? 0) + 1;

    const arrLen = (v: unknown) => (Array.isArray(v) ? v.length : 0);
    const completeness = profile
        ? Math.round(
              ([arrLen(profile.education) > 0, arrLen(profile.experience) > 0, arrLen(profile.skills) >= 3, arrLen(profile.interests) > 0, arrLen(profile.targetRoles) > 0].filter(Boolean).length / 5) * 100,
          )
        : 0;

    return {
        hasProfile: Boolean(profile),
        name: profile?.fullName ?? null,
        profileCompleteness: completeness,
        ranked: matches.n,
        readyToSend: { count: ready.length, items: ready.slice(0, 5).map((d) => ({ id: d.id, name: d.founder?.name ?? "", startup: d.founder?.startup?.name ?? "", subject: d.subject })) },
        generating: drafts.filter((d) => d.status === "generating").length,
        sent: { last28Days: sent.filter((d) => new Date(d.sentAt!).getTime() >= since28).length, today: sent.filter((d) => day(d.sentAt!) === day(new Date().toISOString())).length, dailyCap: Number(DAILY_SEND_CAP), total: sent.length },
        scheduled: drafts.filter((d) => d.status === "scheduled").length,
        funnel,
        replyRate: funnel.contacted + funnel.replied + funnel.meeting_set + funnel.completed > 0
            ? Math.round(((funnel.replied! + funnel.meeting_set! + funnel.completed!) / (funnel.contacted! + funnel.replied! + funnel.meeting_set! + funnel.completed!)) * 100)
            : 0,
        activity,
        followUpsDue: (await followUpsDue(userId)).map((c) => ({ founderId: c.founderId, cardId: c.id, name: c.person?.name ?? "", startup: c.person?.startup ?? "", lastContactAt: c.lastContactAt })),
    };
};

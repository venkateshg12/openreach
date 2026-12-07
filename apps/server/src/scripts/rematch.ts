import "dotenv/config";
import { db, orm } from "../prisma/db";
import { computeMatches } from "../services/match.service";

/*
  Re-ranks every user who has a saved profile. Run it after seeding new startups or changing the
  scoring weights, since saved rankings are only recomputed when a user saves their profile.
 */
const main = async () => {
    const profiles = await orm.Profile.select("userId").all();
    for (const { userId } of profiles) {
        const ranked = await computeMatches(userId);
        console.log(`[rematch] ${userId}: ${ranked} people ranked`);
    }
    console.log(`[rematch] done: ${profiles.length} users`);
    await db.close();
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});

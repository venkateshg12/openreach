import { Router } from "express";
import { aiWorkLimiter, protectedApiLimiter, sendLimiter } from "../config/ratelimiter";
import * as drafts from "../controllers/draft.controller";
import * as gmail from "../controllers/gmail.controller";
import * as people from "../controllers/people.controller";
import * as pipeline from "../controllers/pipeline.controller";
import * as profile from "../controllers/profile.controller";
import authenticate from "../middleware/authenticate";
import { attachmentUpload, cvUpload } from "../middleware/upload";

/* Every openReach feature route. All need a signed-in user; model work and sending have their own limits. */
export const outreachRoutes = Router();

// Google redirects the browser here without our auth header flow; the signed state identifies the user.
outreachRoutes.get("/gmail/callback", gmail.gmailCallbackHandler);

outreachRoutes.use(authenticate, protectedApiLimiter);

outreachRoutes.get("/profile", profile.getProfileHandler);
outreachRoutes.post("/profile/extract", aiWorkLimiter, cvUpload.single("cv"), profile.extractProfileHandler);
outreachRoutes.put("/profile", profile.saveProfileHandler);

outreachRoutes.get("/people", people.listPeopleHandler);
outreachRoutes.get("/people/filters", people.filterOptionsHandler);
outreachRoutes.get("/people/:founderId", people.getPersonHandler);
outreachRoutes.post("/people/:founderId/follow-up", drafts.followUpHandler);
outreachRoutes.post("/matches/recompute", people.recomputeMatchesHandler);

outreachRoutes.get("/drafts", drafts.listDraftsHandler);
outreachRoutes.post("/drafts", aiWorkLimiter, drafts.createDraftsHandler);
outreachRoutes.get("/drafts/:id", drafts.getDraftHandler);
outreachRoutes.patch("/drafts/:id", drafts.updateDraftHandler);
outreachRoutes.post("/drafts/:id/regenerate", aiWorkLimiter, drafts.regenerateDraftHandler);
outreachRoutes.post("/drafts/:id/send", sendLimiter, drafts.sendDraftHandler);
outreachRoutes.post("/drafts/:id/unschedule", drafts.unscheduleDraftHandler);
outreachRoutes.delete("/drafts/:id", drafts.deleteDraftHandler);
outreachRoutes.post("/drafts/:id/attachments", attachmentUpload.array("files"), drafts.addAttachmentsHandler);
outreachRoutes.get("/drafts/:id/attachments/:attachmentId", drafts.downloadAttachmentHandler);
outreachRoutes.delete("/drafts/:id/attachments/:attachmentId", drafts.removeAttachmentHandler);

outreachRoutes.get("/template", drafts.getTemplateHandler);
outreachRoutes.put("/template", drafts.saveTemplateHandler);

outreachRoutes.get("/pipeline", pipeline.listCardsHandler);
outreachRoutes.patch("/pipeline/:id", pipeline.updateCardHandler);
outreachRoutes.get("/meetings", pipeline.listMeetingsHandler);
outreachRoutes.get("/dashboard", pipeline.dashboardHandler);

outreachRoutes.get("/gmail/connect", gmail.gmailConnectHandler);
outreachRoutes.delete("/gmail", gmail.gmailDisconnectHandler);
outreachRoutes.get("/system/status", gmail.systemStatusHandler);

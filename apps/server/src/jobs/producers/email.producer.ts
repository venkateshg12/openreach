import { JOB_NAMES } from "../../constants/queue";
import { PasswordResetPayload, VerifyEmailPayload } from "../interfaces/jobPayload";
import { emailQueue } from "../queues/email.queue";
import { hashVerificationToken } from "../../utils/auth/verificationToken";

// Job ids are logged by the worker, so they carry the token's hash, never the token itself.

export class EmailProducer {
    static async sendVerifyEmail(payload: VerifyEmailPayload) {
        return emailQueue.add(JOB_NAMES.EMAIL.VERIFY_EMAIL, payload, {
            // Deduplicates so the same token isn't queued twice
            jobId: `verify:${payload.userId}:${hashVerificationToken(payload.verificationToken)}`,
        });
    }

    // Keep this alias only if existing callers use `sendVerifyMail`
    static async sendVerifyMail(payload: VerifyEmailPayload) {
        return this.sendVerifyEmail(payload);
    }

    static async sendPasswordReset(payload: PasswordResetPayload) {
        return emailQueue.add(JOB_NAMES.EMAIL.PASSWORD_RESET, payload, {
            // Deduplicates so the same reset token isn't queued twice
            jobId: `reset:${payload.userId}:${hashVerificationToken(payload.resetToken)}`,
        });
    }
}

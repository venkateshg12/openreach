export const QUEUE_NAMES = {
    EMAIL : 'email-queue',
    MAINTENANCE : 'maintenance-queue',
    OUTREACH : 'outreach-queue'
} as const;

export const JOB_NAMES = {
    EMAIL : {
        VERIFY_EMAIL : 'send_verify_email',
        PASSWORD_RESET : 'send_password_reset'
    },
    MAINTENANCE : {
        DELETE_EXPIRED_AUTH : 'delete_expired_auth'
    },
    OUTREACH : {
        // write one draft with the model chain (or the template fallback)
        DRAFT : 'draft_email',
        // send one approved draft through the user's Gmail; delayed when scheduled
        SEND : 'send_email'
    }
} as const;

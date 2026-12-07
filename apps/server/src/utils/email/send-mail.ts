import { NODE_ENV } from "../../constants/env";
import { appSenderConfigured, sendAsApp } from "../../services/gmail.service";

export interface MailOptions {
    to: string;
    subject: string;
    text: string;
    html: string;
}

/*
  Account emails (verification, password reset). They go out from the app's own Gmail sender
  (GMAIL_SENDER_REFRESH_TOKEN + GMAIL_SENDER_EMAIL). Without it, or when a send fails, the
  email is printed to the API log so the link isn't lost. In production the body is left out, because
  anyone reading the log could use the link to take over the account. A failed send also returns its error, so the
  queue retries it.
 */
export const sendMail = async (options: MailOptions): Promise<{ data: { id: string } | null; error: Error | null }> => {
    let failure: Error | null = null;
    if (appSenderConfigured()) {
        try {
            const { messageId } = await sendAsApp({ to: options.to, subject: options.subject, text: options.text, html: options.html, fromName: "openReach" });
            return { data: { id: messageId }, error: null };
        } catch (error) {
            failure = error as Error;
            console.error("[gmail] account email failed:", failure.message);
        }
    }

    console.log("--- ACCOUNT EMAIL (not sent) ---");
    console.log(`To: ${options.to}`);
    console.log(`Subject: ${options.subject}`);
    console.log(`Body: ${NODE_ENV === "production" ? "[hidden in production]" : options.text}`);
    console.log("------------------------------");
    return { data: null, error: failure };
};

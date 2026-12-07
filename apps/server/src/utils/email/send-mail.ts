import { appSenderConfigured, sendAsApp } from "../../services/gmail.service";

export interface MailOptions {
    to: string;
    subject: string;
    text: string;
    html: string;
}

/*
  Account emails (verification, password reset). They go out from the app's own Gmail sender
  (GMAIL_SENDER_REFRESH_TOKEN + GMAIL_SENDER_EMAIL). If that isn't configured, or a send fails,
  the email is printed to the API log instead, so the link is never lost in development.
 */
export const sendMail = async (options: MailOptions) => {
    if (appSenderConfigured()) {
        try {
            const { messageId } = await sendAsApp({ to: options.to, subject: options.subject, text: options.text, html: options.html, fromName: "openReach" });
            return { data: { id: messageId }, error: null };
        } catch (error) {
            console.error("[gmail] account email failed, printing it to the log instead:", (error as Error).message);
        }
    }

    console.log("--- DEVELOPMENT MAIL SEND ---");
    console.log(`To: ${options.to}`);
    console.log(`Subject: ${options.subject}`);
    console.log(`Body: ${options.text}`);
    console.log("------------------------------");
    return { data: null, error: null };
};

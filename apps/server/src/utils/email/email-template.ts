import { CLIENT_URL } from "../../constants/env";
import { emailVerificationTemplate, passwordResetTemplate } from "./html-template";

export const getVerificationEmail = (token: string) => {
    const emailVerificationLink = `${CLIENT_URL}/auth/verify/${token}`;

    return {
        subject: "Activate your openReach account",
        text: `Thanks for signing up for openReach. Activate your account with this link (it expires in 10 minutes):\n\n${emailVerificationLink}\n\nIf you didn't create this account, you can ignore this email.`,
        html: emailVerificationTemplate(emailVerificationLink)
    };
};

export const getPasswordResetEmail = (token: string) => {
    const resetLink = `${CLIENT_URL}/password/reset/${token}`;
    return {
        subject: "Reset your openReach password",
        text: `Choose a new openReach password with this link (it expires in 10 minutes):\n\n${resetLink}\n\nIf you didn't ask for this, you can ignore this email.`,
        html: passwordResetTemplate(resetLink)
    };
};

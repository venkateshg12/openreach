/*
  Account emails, in openReach's Warm Paper colours. Email clients ignore stylesheets, so every style is
  inline and the layout is a table. Both emails share one layout; only the words and the link differ.
 */
interface AccountEmail {
    title: string;
    intro: string;
    button: string;
    link: string;
    ignore: string;
}

const accountEmail = ({ title, intro, button, link, ignore }: AccountEmail) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#faf7f4;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr>
<td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #ece6e0;border-radius:20px;">
<tr>
<td style="padding:36px 32px;">
<p style="margin:0 0 28px;color:#1d2433;font-size:20px;font-weight:bold;">openReach</p>
<h1 style="margin:0 0 12px;color:#1d2433;font-size:24px;line-height:1.3;">${title}</h1>
<p style="margin:0 0 28px;color:#6f6a66;font-size:16px;line-height:1.6;">${intro}</p>
<a href="${link}" style="display:inline-block;background:#1d2433;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:15px;font-weight:bold;">${button}</a>
<p style="margin:28px 0 0;color:#6f6a66;font-size:14px;line-height:1.6;">This link works once and expires in 10 minutes. ${ignore}</p>
<p style="margin:24px 0 0;padding-top:20px;border-top:1px solid #ece6e0;color:#6f6a66;font-size:13px;line-height:1.6;word-break:break-all;">If the button doesn't work, open this link:<br /><a href="${link}" style="color:#0b6fa4;">${link}</a></p>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

export const emailVerificationTemplate = (link: string) =>
    accountEmail({
        title: "Activate your account",
        intro: "Thanks for signing up. Confirm your email address, then upload your CV to see which founders you have the most in common with.",
        button: "Activate account",
        link,
        ignore: "If you didn't create this account, you can ignore this email.",
    });

export const passwordResetTemplate = (link: string) =>
    accountEmail({
        title: "Reset your password",
        intro: "We received a request to reset your openReach password. Use the button below to choose a new one.",
        button: "Choose a new password",
        link,
        ignore: "If you didn't ask for this, you can ignore this email and your password stays the same.",
    });

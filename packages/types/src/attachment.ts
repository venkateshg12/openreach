/*
  Email attachments: the rules both sides enforce. The client checks them before uploading so the user
  gets an instant answer; the server checks them again and decides by the file's own bytes and name,
  never by what the browser claims.
 */

export const ATTACHMENT_LIMITS = {
    /** Fewer than 10 files per email. */
    maxFiles: 9,
    /** Each file must be under 1 MB. */
    maxFileBytes: 1024 * 1024,
} as const;

/** Allowed file types, by extension, with the MIME type the email declares for them. */
export const ATTACHMENT_TYPES: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    csv: "text/csv",
    md: "text/markdown",
};

/** For the file picker's `accept` attribute. */
export const ATTACHMENT_ACCEPT = Object.keys(ATTACHMENT_TYPES).map((ext) => `.${ext}`).join(",");
export const IMAGE_ACCEPT = ".png,.jpg,.jpeg,.gif,.webp";

export const extensionOf = (filename: string) => (/\.([a-z0-9]+)$/i.exec(filename)?.[1] ?? "").toLowerCase();

export interface AttachmentInfo {
    id: string;
    filename: string;
    mimeType: string;
    size: number;
}

export const formatBytes = (bytes: number) =>
    bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, FileType2, Loader2, Presentation, X } from "lucide-react";
import { extensionOf, formatBytes, type AttachmentInfo } from "@repo/types";
import { getAttachmentBlob } from "@/api/outreach";
import { errorMessage, toast } from "@/store/toast.store";

const iconFor = (filename: string) => {
  const ext = extensionOf(filename);
  if (ext === "pdf") return { Icon: FileType2, tone: "bg-danger text-danger-ink" };
  if (["xls", "xlsx", "csv"].includes(ext)) return { Icon: FileSpreadsheet, tone: "bg-success text-success-ink" };
  if (["ppt", "pptx"].includes(ext)) return { Icon: Presentation, tone: "bg-peach-tag text-peach-ink" };
  return { Icon: FileText, tone: "bg-sky text-sky-ink" };
};

/** A thumbnail for images (fetched with the session cookie), an icon for everything else. */
function Preview({ draftId, file }: { draftId: string; file: AttachmentInfo }) {
  const isImage = file.mimeType.startsWith("image/");
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!isImage) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    getAttachmentBlob(draftId, file.id)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [draftId, file.id, isImage]);

  if (isImage) {
    return url ? <img src={url} alt="" className="size-9 shrink-0 rounded-lg object-cover" /> : <span className="size-9 shrink-0 animate-pulse rounded-lg bg-muted" />;
  }
  const { Icon, tone } = iconFor(file.filename);
  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

const download = async (draftId: string, file: AttachmentInfo) => {
  try {
    const blob = await getAttachmentBlob(draftId, file.id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    toast.error("Couldn't open the file", errorMessage(e));
  }
};

export function AttachmentChip({ draftId, file, onRemove, removing }: { draftId: string; file: AttachmentInfo; onRemove?: () => void; removing?: boolean }) {
  return (
    <div className={`group flex max-w-[15rem] items-center gap-2.5 rounded-xl border bg-background py-1.5 pr-1.5 pl-1.5 transition-opacity animate-in fade-in zoom-in-95 duration-200 ${removing ? "opacity-50" : ""}`}>
      <button type="button" onClick={() => void download(draftId, file)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left" title={`Download ${file.filename}`}>
        <Preview draftId={draftId} file={file} />
        <span className="min-w-0">
          <span className="block truncate text-xs font-medium">{file.filename}</span>
          <span className="block text-[11px] text-muted-foreground">{formatBytes(file.size)}</span>
        </span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          disabled={removing}
          aria-label={`Remove ${file.filename}`}
          className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-default"
        >
          {removing ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
        </button>
      )}
    </div>
  );
}

/** A file still uploading. */
export function UploadingChip({ name, size }: { name: string; size: number }) {
  return (
    <div className="flex max-w-[15rem] items-center gap-2.5 rounded-xl border border-dashed bg-background p-1.5 pr-3 animate-in fade-in duration-200">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
        <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium">{name}</span>
        <span className="block text-[11px] text-muted-foreground">Uploading · {formatBytes(size)}</span>
      </span>
    </div>
  );
}

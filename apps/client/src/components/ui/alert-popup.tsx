import React from "react";
import { Modal } from "./modal";
import { Button } from "./button";
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from "lucide-react";
import { LoadingDots } from "./loading-dots";
import { cn } from "@/lib/utils";
import type { AlertPopupProps } from "@/types";



export const AlertPopup: React.FC<AlertPopupProps> = ({
  isOpen,
  type,
  title,
  description,
  onClose,
  actionLabel = "Close",
  onAction,
  autoCloseDuration,
  isActionPending = false,
}) => {

   // Add auto-close timer hook:
  React.useEffect(() => {
    if (isOpen && autoCloseDuration) {
      const timer = setTimeout(() => {
        onClose();
      }, autoCloseDuration);
      return () => clearTimeout(timer);
    }
  }, [isOpen, autoCloseDuration, onClose]);

  const config = {
    success: {
      icon: <CheckCircle2 className="size-8" />,
      bg: "bg-success text-success-ink",
      buttonClass: "",
    },
    error: {
      icon: <AlertCircle className="size-8" />,
      bg: "bg-danger text-danger-ink",
      buttonClass: "",
    },
    info: {
      icon: <Info className="size-8" />,
      bg: "bg-sky text-sky-ink",
      buttonClass: "",
    },
    warning: {
      icon: <AlertTriangle className="size-8" />,
      bg: "bg-butter text-butter-ink",
      buttonClass: "",
    },
  };

  const current = config[type];

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="relative overflow-hidden rounded-[28px] border bg-card p-8 text-foreground shadow-pop pointer-events-auto">

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute right-4 top-4 rounded-lg p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer z-50 pointer-events-auto"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center mt-2">
          <div className={cn("mb-5 inline-flex size-16 items-center justify-center rounded-full", current.bg)}>
            {current.icon}
          </div>

          <h3 className="mb-2 text-2xl font-bold tracking-tight">
            {title}
          </h3>

          <div className="mb-7 max-w-sm text-[15px] leading-relaxed text-muted-foreground">
            {description}
          </div>

          <Button
            type="button"
            disabled={isActionPending}
            onClick={(e) => {
              e.stopPropagation();
              if (isActionPending) return;
              if (onAction) {
                onAction();
              } else {
                onClose();
              }
            }}
            className={cn(
              "h-12 w-full text-base cursor-pointer z-50 pointer-events-auto",
              current.buttonClass
            )}
          >
            {isActionPending ? <LoadingDots /> : actionLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
